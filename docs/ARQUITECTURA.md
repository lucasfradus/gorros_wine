# Arquitectura

Sitio de la vinoteca **Gorros Wine** (Pilar, Buenos Aires): la tienda pública más
un panel de administración.

## Stack

| Pieza | Qué se usa |
| --- | --- |
| Framework | Next.js 15 — App Router, Server Components, Server Actions |
| Base de datos | PostgreSQL 17 + Drizzle ORM (`drizzle-kit` para migraciones) |
| Estilos | CSS Modules + tokens en `app/globals.css`. Sin framework de CSS |
| Tipografías | `next/font/google` (Fraunces + Jost), autoalojadas en el build |
| Autenticación | Propia: sesiones en base, cookie `gw_session`, bcrypt |
| Validación | zod v4 |
| Contenido | CMS propio: tabla clave/valor + registro tipado en `lib/content/` |
| Imágenes | Bucket S3 de Railway (privado), servidas por `/media/[...key]` |

Sin Prisma, sin NextAuth, sin Tailwind. Ver `AGENTS.md` antes de escribir código.

## Las dos mitades del sitio

Los grupos de rutas no aparecen en la URL; existen para darle a cada mitad su
propio layout.

```
app/
├── (store)/              público — fondo negro, nav, footer, age gate
│   ├── page.tsx          home
│   ├── catalogo/         grilla con filtros (?tipo=)
│   ├── producto/[id]/    ficha, SSG
│   ├── buscar/           por nombre, bodega, uva o región
│   ├── carrito/          pedido y subtotal
│   ├── club/  eventos/  nosotros/  cuenta/
│   └── terminos/  privacidad/
│
├── media/[...key]/       sirve desde el bucket toda imagen subida al panel
│
└── (admin)/              panel — su propio layout, sin nav de tienda
    └── admin/
        ├── login/        pantalla de ingreso
        └── (panel)/      todo lo que exige sesión
            ├── page.tsx  inicio del panel
            ├── clientes/ agenda del negocio y cuenta corriente
            ├── productos/ ABM del catálogo + cotización del dólar
            ├── categorias/ qué clase de cosa es cada producto (con árbol)
            ├── bodegas/  ABM de proveedores y su contacto comercial
            ├── varietales/ las uvas que se pueden elegir en un vino
            ├── contenido/ textos e imágenes del sitio
            ├── usuarios/ alta, edición, roles, activar/desactivar
            └── cuenta/   mi perfil y cambio de contraseña
```

Las rutas de venta —`catalogo/`, `producto/[id]/`, `buscar/`, `carrito/` y
`cuenta/`— están **apagadas**: responden 404. El porqué, abajo.

## De dónde salen los datos

Hoy conviven tres fuentes, y conviene tenerlo claro:

- **El catálogo que muestra la tienda vive en `lib/data.ts`**, como arrays de
  TypeScript. Es la razón por la que `/catalogo` y las fichas se pueden generar
  estáticas.
- **Los textos y las fotos del sitio salen del CMS** (ver abajo).
- **El catálogo editable vive en la base**: además de `users`, `sessions`,
  `content` y `media` están `categorias`, `varietales`, `bodegas`, `productos`,
  `producto_varietales` y `cotizaciones` (`lib/db/schema.ts`), que se editan
  desde la sección Catálogo del panel.
- **Los eventos también viven en la base** (`eventos`), y a diferencia del
  catálogo **la tienda ya los lee**: ver la sección de abajo.
- **Los clientes y su cuenta corriente también**: `clientes` y `movimientos_cc`
  (ver más abajo).

O sea que **el catálogo que se carga en el panel todavía no se ve en la
tienda**. Fue a propósito: mover el render público a la base cambia
`/catalogo`, `/producto/[id]`, `/buscar` y la home, y las saca del render
estático. Es la iteración que sigue, y va en worktree.

### Mientras tanto, la tienda está apagada

Lo que un visitante vería hoy es el catálogo de muestra de `lib/data.ts`:
veintiséis vinos con precios inventados. Prometer envíos y precios que no
existen es peor que no tener catálogo, así que la mitad de venta del sitio
público cuelga de una constante, en `lib/ventas.ts`:

```ts
export const VENTAS_ACTIVAS = false;
```

Con eso en `false`:

- La home pierde las etiquetas destacadas y el "cómo comprar".
- El nav pierde Catálogo, Buscar, Cuenta y Carrito; el footer, Catálogo.
- El layout de `(store)` no monta el `CartProvider`: sin quien lo consuma, no
  hay lectura de `localStorage` en ninguna página.
- `/catalogo`, `/producto/:id`, `/carrito`, `/buscar` y `/cuenta` responden 404
  (`requireVentas()`, al estilo de `requireUser()`) y salen del sitemap.
- Los botones del hero y del cierre de Nosotros, que llevaban al catálogo,
  abren el WhatsApp del local.

No se borró nada: la grilla, la ficha, el carrito y la búsqueda esperan enteras
del otro lado del flag, para enchufarse a los datos reales cuando el catálogo de
la base salga a la tienda. `robots.txt` **no** las menciona a propósito: un
`Disallow` le impediría a Google entrar, ver el 404 y sacar esas URLs del
índice.

Para volver a prenderla alcanza con poner `true`, y revisar desde el panel el
texto de los dos botones que mientras tanto dicen "Escribinos".

Los eventos son la excepción, y sirven de ensayo de ese camino: se cargan en el
panel y **la tienda ya los lee**, sin perder el prerender. Cómo, en la sección
que sigue.

Sobre el modelo del catálogo, cuatro decisiones que se explican una sola vez:

- **La categoría decide la ficha.** La vinoteca no vende sólo vino: también
  accesorios, heladeras y regalería. `categorias.esVino` dice si los productos
  de esa categoría llevan bodega, varietales, añada, guarda y maridajes. Las
  subcategorías (dos niveles, "Accesorios › Copas") lo heredan al guardarse.
- **Una sola tabla `productos`, con los campos de vino en nullable.** Se
  eligió sobre una tabla `vinos` aparte para que el listado, los filtros y la
  búsqueda no lleven joins. Como la base entonces no puede garantizar la
  coherencia, la garantiza `armarFila()` en `productos/actions.ts`: si la
  categoría no es de vino, esos campos se fuerzan a `null` en vez de guardarse
  a medias.

- **La plata va en centavos enteros**, nunca en `float`. Un producto guarda su
  precio en su moneda (`ARS` o `USD`); el equivalente en pesos **no se guarda**,
  se calcula contra la última fila de `cotizaciones` (ver `lib/precio.ts`). Si
  se guardara, cada movimiento del dólar obligaría a reescribir el catálogo.
- **`cotizaciones` es un historial**, no una fila que se pisa: la vigente es la
  última. No hay upsert que escribir y queda asentado quién movió el dólar.

## La agenda de eventos

Las catas y encuentros **sí** están en la base, desde la iteración del ABM. Se
cargan en **Eventos**, en el panel, y se leen con `lib/eventos.ts`.

Un evento es **un día**, no un rango ni un instante: de `comienza` salen el día
y el mes que muestra la tarjeta, y nada más. La tienda lista los próximos con
botón de reserva y, debajo, los seis últimos que ya pasaron, apagados y sin
botón. El panel no tiene ese tope, que es donde el histórico completo se viene
a buscar.

Tres cosas que no son obvias:

- **`comienza` es una columna `date` en modo string**, no un `timestamp`. El
  valor viaja como `"2026-09-18"` de Postgres al `<input type="date">` y de
  vuelta, sin pasar nunca por un `Date`, y ésa es toda la razón por la que la
  agenda no tiene una sola línea de huso horario pese a que producción corre en
  UTC. Vale al revés también: convertir esa fecha a `Date` para formatearla la
  ancla a medianoche UTC y la muestra **un día antes** en Buenos Aires. Por eso
  `formatDia` y `formatMes` en `lib/format.ts` leen el string a mano.
- **El corte entre próximos y pasados es el día, no el instante**: una cata de
  hoy sigue siendo próxima hasta que el día termina. Se compara `comienza`
  contra `hoyEnArgentina()` como strings, que en formato `AAAA-MM-DD` ordenan
  igual alfabética que cronológicamente.
- **La lectura va cacheada con el tag `eventos`, y además con un techo de
  quince minutos.** El tag cubre las ediciones del panel; el techo cubre el
  cambio de día, porque la agenda cambia **sola**: a la medianoche el evento de
  ayer se pasa a la lista de pasados sin que nadie toque nada.

Los textos que rodean a la agenda —volanta, título, bajada, galería, el aviso
de "no hay fechas"— siguen siendo del CMS.

## Clientes y cuenta corriente

Los **clientes** son los del negocio y no los `users` del panel: un cliente
compra vino y debe plata, un user entra al admin.

Dos decisiones explican todo lo demás.

**El saldo no es una columna: es la suma de los movimientos.** Un saldo guardado
es la forma clásica de que la cuenta y el historial dejen de coincidir sin que
nadie sepa cuál de los dos miente. De ahí sale gratis la corrección de errores:
anular es agregar la operación inversa, el par se cancela solo al sumar, y el
extracto de hace tres meses sigue diciendo lo que decía. Por eso acá **no hay
`UPDATE` ni `DELETE`** sobre un movimiento.

**La moneda es del movimiento, no del cliente.** Cada cliente tiene dos saldos
que conviven —pesos y dólares— y el dólar no se pesifica solo: se pesifica el
día que se decide, en una fila `conversion` que guarda el tipo de cambio que se
arregló en ese momento. Por eso `movimientos_cc` no tiene una columna `moneda`
sino dos de importe (`delta_ars_centavos` y `delta_usd_centavos`): es lo que
permite que una conversión mueva las dos a la vez.

Una operación del mundo real puede ser más de una fila. "Me dejó USD 2.000" y
"los contamos contra la deuda en pesos" son dos hechos distintos, y el segundo
es opcional, porque a veces esos dólares se quedan quietos como saldo a favor.
Las filas de una misma operación comparten `grupo_id`, y es el grupo lo que se
anula — nunca media operación.

| Archivo | Qué hace |
| --- | --- |
| `lib/cuenta-corriente.ts` | Las reglas, **sin tocar la base**: saldo, signos, conversión, límite, parseo de importes |
| `lib/db/cuenta.ts` | Las consultas (hoy, los saldos del listado en una sola agregada) |
| `clientes/actions.ts` | Datos del cliente — los dos roles, `requireUser()` |
| `clientes/cuenta-actions.ts` | Movimientos — **sólo admin**, detrás de `requireCuentaCorriente()` |

Que las reglas no hagan I/O no es prolijidad: es lo que deja probar la
aritmética de la plata sin levantar Postgres. `npm run prueba:cuenta` la cubre.

El tipo de cambio de una operación **siempre** es el que se pactó en esa
operación, y nunca uno de referencia.

## Facturación de los cobros de Mercado Pago

Los cobros que entran por MP se traen a `movimientos_mp` y se facturan uno por
uno desde **Facturación** (sólo admin, `requireFacturacion()`). La factura la
emite **Facturante.com**, que habla con ARCA: certificado, numeración, CAE, PDF.
Gorros es Responsable Inscripto y factura con un solo CUIT y un solo punto de
venta, configurados por entorno (`.env.example`).

**La letra no se elige: sale del receptor.** A un responsable inscripto le
corresponde A; a un consumidor final o un exento, B. Monotributo queda afuera
hasta verificar su código de Facturante con una emisión real.

**Un cobro, una factura viva**, y lo garantiza la base: un índice único parcial
sobre `comprobantes.movimiento_id` que ignora las rechazadas, las fallidas y las
anuladas. Dos clics o dos pestañas no sacan dos facturas. (Las manuales, con
`movimiento_id` NULL, no chocan entre sí: Postgres no iguala dos NULL.)

**`en_proceso` no es un error.** Facturante tarda 13-20 s, así que la action
reserva la fila (`pendiente`) y manda el POST en `after()`. Si no hay respuesta
usable —timeout, red—, el comprobante pudo haberse emitido igual, y Facturante
**no deduplica**: reintentar a ciegas saca la factura dos veces. Así que queda
`en_proceso` y lo cierra:

1. el **webhook** de Facturante (`/api/webhooks/facturante/…`), que llega con el
   CAE. Sólo desplegado: a localhost no llega;
2. "Consultar estado", si Facturante llegó a devolver su id interno;
3. una persona, si no: después de 2 minutos la pantalla pide revisar el panel de
   Facturante y ofrece marcarlo como no emitido, que libera el cobro.

**Anular es emitir una nota de crédito** por el total, con la misma letra y
asociada a la factura. Cuando la NC queda autorizada, la factura pasa a
`anulado` y el cobro se puede volver a facturar. Ninguna fila se borra.

### Pantallas

| Ruta | Qué muestra |
| --- | --- |
| `/admin/facturacion` | El inicio: todos los comprobantes (facturas y NC, manuales y de MP), con búsqueda y filtros |
| `/admin/facturacion/manual` | **Nueva factura**: receptor y renglones |
| `/admin/facturacion/manual/[id]` | Detalle de una factura manual y sus NC (donde se anula) |
| `/admin/facturacion/cobros` | Los cobros de MP, para facturarlos uno por uno |
| `/admin/facturacion/[id]` | Detalle de un cobro de MP y sus comprobantes |
| `/admin/facturacion/exportar` | Baja en `.xlsx` lo mismo que muestra el inicio (mismos parámetros de URL), con neto, IVA y percepción |

`/admin/facturacion/comprobantes` redirige al inicio (era la lista antes).

En el menú lateral, Facturación es sólo el inicio y la factura manual. Los
cobros de MP y los presupuestos y recibos van en la sección **Cobros**, y la
cuenta de MP en **Configuración**, aunque sus URLs sigan colgando de
`/admin/facturacion` (`nav-links.tsx` marca el ítem por el prefijo más largo).

**Neto e IVA no se guardan**: se derivan de los renglones con la regla de
`calcular()` (`lib/facturacion/desglose.ts`). La pantalla y el Excel usan la
misma consulta (`comprobantesConDesglose`) y los mismos filtros
(`facturacion/filtros.ts`), así que dicen lo mismo.

### El cliente de la factura

El receptor se elige con un buscador de clientes (nombre, apodo, razón social
o CUIT/DNI) o se carga a mano. Qué cliente queda asociado lo decide
`resolverCliente()` en `lib/facturacion/emitir.ts`, **dentro de la transacción
del comprobante**; las reglas están en `lib/facturacion/cliente-receptor.ts`:

1. **El elegido**, si se eligió uno.
2. Si no, **el que ya tiene ese CUIT o DNI** (comparado por dígitos), aunque se
   haya tildado "Guardar como cliente": no se duplica.
3. Si no, **uno nuevo**, sólo con "Guardar como cliente" (viene tildado) y con
   nombre.

Al cliente que ya existía se le **completan los campos vacíos**, nunca se pisan.
Localidad y provincia, sólo si la calle es la misma que la que tiene cargada.
Si el mail ya es de otro cliente, se guarda sin mail. La ficha del cliente
lista sus últimos comprobantes.

### Datos del receptor desde el padrón de ARCA

Al tipear un CUIT válido que no es de un cliente cargado, el receptor se
completa solo: razón social, condición frente al IVA, calle, localidad y
provincia. Lo mismo hace "Completar desde ARCA" en el alta de un cliente. Todo
queda editable.

- La consulta es `POST /User/VerifyCuit` de Facturante (`consultarCuit` en
  `lib/facturante/client.ts`), con el mismo usuario que emite: no hace falta
  certificado propio ni trámite en ARCA.
- La respuesta trae la provincia y la ciudad como ids. La provincia es la
  posición en `PROVINCIAS`; la ciudad se nombra con `GET /State/{id}/City`. Las
  reglas puras están en `lib/facturante/padron.ts` y la búsqueda con caché en
  memoria, en `lib/facturacion/buscar-cuit.ts`.
- **En el sandbox no viene el domicilio** (sólo razón social y condición), y su
  tabla de ciudades no coincide con la de producción. Para probar el domicilio
  hay que ir contra producción, que es sólo lectura.

### Facturas manuales

Lo que se vende fuera de MP (mostrador, mayorista, transferencia) se factura
desde **Facturación → Nueva factura**. Es el mismo ciclo de vida, con tres
diferencias:

- **Sin cobro detrás**: `comprobantes.movimiento_id` es NULL (y el de su NC
  también). No hay otra columna que diga "manual".
- **Renglones**: del catálogo o libres, con cantidad, precio y descuento %.
  El precio se carga con o sin IVA (dos columnas enlazadas en
  `renglones.tsx`); lo que se guarda y se factura es siempre el precio con
  IVA, y el sin IVA es sólo una forma de tipearlo (`conIvaDeNeto`). Se guardan en `comprobante_items`, que es lo que se consulta
  para saber qué se vendió; el `request_payload` sigue siendo lo que se mandó.
  La factura de un cobro de MP arranca con un renglón por el total y admite
  varios conceptos, pero su total, percepción incluida, tiene que ser igual al
  cobro: lo exige `reservar`, además de la pantalla.
  - **El descuento va dentro del precio unitario**, redondeado por unidad, y
    nombrado en la descripción ("(10% dto.)"). Como bonificación del ítem, el
    PDF de la Factura B de Facturante la imprime mal: 6 botellas al 10% salen
    "-60 %".
- **Doble envío**: sin un cobro no hay índice único que lo frene. El
  formulario trae un uuid generado al dibujarse, que es el id del comprobante,
  así que un segundo envío choca con la PK.
- **Vista previa**: las dos facturas (manual y de cobro) pasan por un
  `<dialog>` con la factura armada (`vista-previa.tsx`) antes de emitir. Lo
  emitido no se edita: se anula con nota de crédito.

**Fecha de la factura** (`comprobantes.fecha`, la fiscal, que no es
`created_at`). La manual se elige; la de un cobro y la NC salen con la de hoy.
El rango sale de `rangoDeFecha` en `lib/facturacion/reglas.ts`:

- **Hasta 10 días atrás**: se factura con **concepto 3, Productos y
  Servicios** (`GOOD_PRODUCTOS_Y_SERVICIOS` en `mappers.ts`), y para ése ARCA
  acepta N-10 a N+10 (manual WSFEv1, CbteFch); con Bienes serían 5. A cambio
  el request lleva el período del servicio (del 1 del mes al día de la
  factura, o desde el día de la venta si fue el mes anterior: el cobro de MP o
  el recibo) y el vencimiento del pago (el mismo día), en `detail.dates`
  (`fechasDe`). La NC copia concepto y período, con fecha y vencimiento
  propios. No se ofrecen fechas futuras: una factura fechada mañana bloquea
  todas las de hoy.
- **Nunca antes que la última de la misma letra** (`ultimasFechas()`): ARCA las
  exige correlativas por tipo y punto de venta. Si igual pasa (una factura
  hecha desde el panel de Facturante), Facturante responde `UNAUTHORIZED` con
  el motivo en `fiscalData.governmentMessage` ("Existe un comprobante con fecha
  posterior…"): se guarda como **rechazado** con ese mensaje.
- El manual de ARCA también dice que la fecha "no podrá exceder el mes de
  presentación". No se probó si eso impide fechar en el mes anterior: si ARCA lo
  rechaza, se ve el motivo y no se pierde nada.

**Formas de pago** (`lib/facturacion/formas-de-pago.ts`): cada una es una
condición de venta del maestro de Facturante (`SELL_CONDITION` en
`mappers.ts`, leído con `GET /SellCondition`). El maestro no tiene "otros", y
sin condición el PDF imprime "Contado"; por eso no hay un "otros" acá.

**Percepción de IVA RG 5329** (3%), en `lib/facturacion/calculo.ts`:

- **A quién**: a un responsable inscripto que revende, marcado en el cliente
  (`clientes.percepcion_iva`).
- **Sobre qué**: el neto de los renglones que son bebida. El default sale de
  `categorias.es_vino`.
- **Desde cuánto**: sólo si supera $3.000 (`RG_5329`).
- **Cómo se manda**: va a Facturante en `header.tributes` con el monto ya
  calculado (`amountType: 1`). Sin ese campo, Facturante lee el monto como
  porcentaje. Se guarda en `comprobantes.tributos` y la NC la copia.

### Presupuestos y recibos

**Facturación → Presupuestos y recibos**: comprobantes **sin validez fiscal**,
para dar en el momento de la venta y facturar después.

- **Tablas propias** (`documentos`, `documento_items`), no `comprobantes`, que
  es fiscal de punta a punta: letra, CAE, estados de Facturante,
  correlatividad. No pasan por Facturante.
- **Numeración** correlativa por tipo (`max + 1` en la transacción, con un
  índice único que hace chocar y renumerar a dos simultáneos).
- **Fecha libre**: sin ARCA no hay días hacia atrás ni correlatividad.
- **Mismos renglones** que la factura manual (`renglones.tsx`), sin
  percepción. Se guardan con el documento y no se editan: se anula.
- **Hoja imprimible** (`documentos/[id]`): siempre en claro, con la leyenda
  "DOCUMENTO NO VÁLIDO COMO FACTURA". El PDF lo arma el navegador al imprimir.
- **Pasar a factura**: abre la factura manual con `?desde=<id>`, con
  renglones, receptor, forma de pago y fecha precargados. La fecha es la del
  documento, corrida a lo más cercano que deja ARCA.
  - **Una factura viva por documento**: cada factura guarda de qué documento
    salió (`comprobantes.documento_id`), con un índice único parcial igual al
    de los cobros. Una factura rechazada, fallida o anulada con NC libera el
    documento para volver a facturarlo.
  - **Factura que revive**: si una factura dada por no emitida aparece
    autorizada después, choca con el índice y `guardarDocumento` la marca
    `DUPLICADO` en vez de pisar a la vigente.
  - **Anular**: un documento con factura viva no se anula. Lo que se anula es
    la factura, con su NC.

`calculo.ts` es una función pura que comparten el formulario, el servidor y la
prueba offline. Los totales se calibraron contra el sandbox de Facturante con
`scripts/_facturante-sandbox.ts`, que se niega a correr contra producción.

El cron diario (`scripts/cron-diario.mjs` → `POST /api/cron/diario`) trae los
cobros de la última semana, reconcilia lo que quedó en proceso y renueva **un**
token de MP por vez: renovar en ráfaga da 429 e invalida los tokens vigentes.

| Archivo | Qué hace |
| --- | --- |
| `lib/mercadopago/` | OAuth, renovación del token, búsqueda y sync de pagos |
| `lib/facturante/` | Cliente HTTP, request y respuesta de Facturante, sin base |
| `lib/facturacion/reglas.ts` | Letra y datos obligatorios del receptor, sin base |
| `lib/facturacion/calculo.ts` | Renglones, descuentos, percepción y totales, sin base |
| `lib/facturacion/cliente-receptor.ts` | Qué se le guarda a un cliente desde una factura, sin base |
| `lib/facturacion/documentos.ts` | Presupuestos y recibos: numeración, anulación, vínculo con la factura |
| `lib/facturacion/{emitir,enviar,guardar,reconciliar,webhook}.ts` | El ciclo de vida del comprobante |
| `lib/facturacion/estado.ts` | Qué estado de facturación tiene un cobro, visto desde sus comprobantes |

`npm run prueba:facturacion` arma los requests de una B, una A, su NC y una
venta de varios renglones con percepción sin mandarlos, y chequea reglas,
cuentas y códigos.

## El CMS de contenido

Todo el copy fijo del sitio —hero, Nosotros, Club, Eventos, pie de página, age
gate, legales y la metadata de SEO— se edita desde **Contenido** en el panel.

Tres piezas, en `lib/content/`:

| Archivo | Qué hace |
| --- | --- |
| `registry.ts` | Declara **qué** se puede editar y **qué dice hoy**. El único archivo que se toca para sumar un campo |
| `get.ts` | `getContent(grupo)` — mezcla lo editado con los originales, en una consulta cacheada |
| `bucket.ts` · `image-size.ts` | Subida al bucket S3 y medidas leídas de la cabecera del archivo |

Dos decisiones que explican el resto:

- **Los textos originales viven en el registro, no en un seed de la base.** La
  tabla `content` guarda **sólo lo que alguien cambió**: una fila por campo
  editado, no por campo del sitio. Con la tabla vacía el sitio se ve exactamente
  como vino con el diseño, un deploy nuevo no arranca en blanco, y "restaurar el
  original" es borrar la fila.
- **La lectura va envuelta en `unstable_cache` con el tag `contenido`.** Sin eso,
  leer contenido volvería dinámica cada página que hoy se prerenderiza. Guardar
  en el panel invalida el tag y las rutas que declara el grupo.

Las imágenes van a un bucket de Railway, que es **privado**: no hay URL pública.
Se sirven proxeadas por `app/media/[...key]/route.ts`, y la clave de cada archivo
es el hash de su contenido — por eso la ruta puede responder con un año de caché
inmutable sin riesgo de mostrar una foto vieja.

El formato de texto es mínimo y propio (`components/rich-text.tsx`): `*acento*`,
`**destacado**`, `## subtítulo`, `- viñeta`, `[texto](destino)`. Se renderiza a
nodos de React, nunca con `dangerouslySetInnerHTML`.

## Autenticación y permisos

Tres capas, y sólo una de ellas es control de acceso:

1. **`middleware.ts`** — corre en Edge, no puede consultar Postgres. Sólo mira si
   *existe* la cookie para redirigir rápido a `/admin/login`. **No es seguridad.**
2. **`lib/auth/index.ts`** — `requireUser()` y `requireUserManager()` validan
   contra la base. Es el punto único de verdad, y va tanto en la página como en
   la Server Action. Nunca alcanza con ponerlo en una sola de las dos.
3. **`lib/auth/permissions.ts`** — quién puede qué, en funciones puras
   (`canManageUsers`, `canEditContent`, `canManageCuentaCorriente`).

### Sesiones

En base, no JWT, y a propósito: una sesión en base **se puede revocar**. Se
desactiva un usuario y sus sesiones mueren en el acto; con un JWT firmado habría
que esperar a que venza.

`sessions.id` guarda el **SHA-256 del token**, no el token. Un dump filtrado de
la base no sirve para entrar a ningún lado. Duración: 30 días fijos, sin
renovación deslizante — Next sólo deja escribir cookies desde una Server Action
o un Route Handler, nunca desde el layout que hace la verificación.

### Roles

| Rol | Alcance |
| --- | --- |
| `admin` | Todo: contenido, catálogo, precios, clientes, plata y usuarios. Puede nombrar otros admin |
| `editor` | Contenido del sitio, catálogo y la ficha de un cliente. No ve Usuarios, ni saldos, ni movimientos |

Dos escalones y no tres: con un equipo chico, un nivel intermedio agrega estados
que mantener sin agregar seguridad (el porqué largo está en `lib/db/schema.ts`).

Dos invariantes que el código defiende explícitamente: **siempre queda al menos
un `admin` activo**, y **nadie se cambia el rol ni se desactiva a sí mismo**.

## Server Actions

Van en un `actions.ts` al lado de la página que las usa. La forma es siempre la
misma:

```ts
"use server"

export async function accionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireUserManager()          // 1. autorizar
  const parsed = esquema.safeParse({ ... })         // 2. validar con zod
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  // 3. reglas de negocio → { error } si no pasan
  await db.update(...)                              // 4. escribir
  revalidatePath("/admin/usuarios")                 // 5. revalidar
  return { ok: "Cambios guardados." }
}
```

El estado siempre es `{ error?: string; ok?: string }`, y el componente lo
consume con `useActionState` de React 19.

## Estilos

Un archivo `.module.css` por componente, al lado del `.tsx`. Los colores salen de
los tokens de `app/globals.css` (`--night`, `--gold`, `--heading`, `--text`,
`--muted`, `--dim`, `--chip`) — no se hardcodean.

## Scripts

| Script | Para qué |
| --- | --- |
| `scripts/worktree.ps1` | Abrir, listar y cerrar worktrees — ver [WORKTREES.md](WORKTREES.md) |
| `scripts/create-admin.mjs` | Crear el primer admin, o recuperarlo si quedó afuera |
| `scripts/migrate.mjs` | Aplicar migraciones en el deploy, sin dependencias de desarrollo |
| `scripts/prueba-cuenta.ts` | `npm run prueba:cuenta` — la aritmética de la cuenta corriente |
| `scripts/_*.mjs` | One-off temporales. Dry-run por defecto, escriben sólo con `APPLY=1` |

```powershell
npm run db:up         # base local en :5432
npm run db:migrate    # aplicar migraciones
npm run admin:crear   # primer dueño
npm run dev           # http://localhost:3000
```
