# Exportar comprobantes a Excel — Plan

> **Para quien lo ejecute**: este plan es autocontenido. Todo el contexto
> necesario está acá; no hace falta releer la conversación donde se decidió.
> Antes de tocar código, leer `AGENTS.md` y `tasks/lessons.md`.
> Los pasos van con checkbox (`- [ ]`) y se marcan a medida que avanzan.

**Objetivo:** desde el inicio de Facturación, un botón «Descargar Excel» baja
los comprobantes que se están viendo —mismo período y mismos filtros— con
número, fecha, CUIT, neto, IVA, percepción del 3% y total, más un resumen
con el neto fiscal del período.

**Enfoque:** los filtros que hoy viven dentro de `facturacion/page.tsx` pasan a
un módulo compartido, para que la página y la exportación filtren exactamente
igual. El desglose neto / IVA / percepción de cada comprobante sale de una
función pura en `lib/facturacion/`, que reusa `netoDeConIva` de `calculo.ts`
sobre los renglones guardados. Un Route Handler arma el `.xlsx` con `exceljs`.
Con el mismo desglose, la pantalla suma Neto, IVA y Percepción a sus totales.

**Ampliado el 2026-12-02:** antes del Excel, se ordena el menú (Tarea 0). La
cabecera de Facturación tenía cuatro botones que no eran de facturación; quedan
solo «Nueva factura» y «Descargar Excel», y el resto pasa al menú lateral.

**Worktree:** `../Gorros-factura-manual` (reusado) · rama `feat/exportar-comprobantes` · puerto `:3003`

---

## Tarea 0: Ordenar el menú (decidido el 2026-12-02)

**Archivos:** modificar `nav-links.tsx`, `facturacion/page.tsx`,
`facturacion/cobros/page.tsx`, `facturacion/documentos/page.tsx`,
`facturacion/cuenta-mp/page.tsx`

Menú lateral elegido por Lucas (NO volver a preguntar):

```
NEGOCIO        Clientes · Facturación
COBROS         Mercado Pago · Presupuestos y recibos
CATÁLOGO       (igual)
SITIO          (igual)
CONFIGURACIÓN  Cuenta de Mercado Pago · Usuarios
CUENTA         Mi cuenta
```

**Las URLs no cambian** (`/admin/facturacion/cobros`, `/documentos`,
`/cuenta-mp`): mover las carpetas obligaría a reescribir imports relativos
(`hoja-factura`, `renglones`…), `revalidatePath`, y el redirect del callback
OAuth de MP, sin ganar nada visible. Todo sigue detrás de `requireFacturacion()`.

- [ ] **Paso 1**: `nav-links.tsx`. Cada ítem lleva su `section`, y el título de
      sección se dibuja cuando cambia respecto del ítem anterior visible. Así
      "Configuración" aparece si se ve Cuenta de MP (`showFacturacion`) o
      Usuarios (`showUsers`), sin casos especiales. Hoy "Sistema" va pegado al
      primer ítem, que con ítems condicionales deja de servir.
- [ ] **Paso 2**: marcar el ítem activo por el **prefijo más largo** que
      coincida, no por `startsWith` suelto: si no, `/admin/facturacion/cobros`
      marca también Facturación. El detalle de un cobro (`/admin/facturacion/<uuid>`)
      tiene que marcar Mercado Pago: un `match` opcional por ítem lo resuelve.
- [ ] **Paso 3**: `facturacion/page.tsx` saca los botones de Presupuestos,
      Cobros y Cuenta de MP. Queda «Nueva factura» (y el Excel, Tarea 4).
- [ ] **Paso 4**: `cobros`, `documentos` y `cuenta-mp` sacan su «← Facturación»
      (`backLink`): ahora se llega desde el menú. Los títulos de página quedan.
- [ ] **Verificar**: `npx tsc --noEmit`. En `:3003`, escritorio y 390px: cada
      pantalla marca su ítem (incluido el detalle de un cobro y de un
      presupuesto), y un `editor` sin Facturación no ve Cobros ni Cuenta de MP.

---

## Contexto

El 2026-11-17 hizo falta pasarle al contador las facturas del 1 al 15 de
noviembre con número, fecha, CUIT, neto, IVA, percepción del 3% y total. El
sistema no tenía forma de sacarlo: la pantalla de Facturación muestra solo el
total de cada comprobante, y no hay exportación. Hubo que consultar la base de
producción a mano y armar el Excel fuera del sistema.

Ese Excel es la referencia de esta iteración. Período 01/11–15/11/2026: 28
comprobantes (23 facturas autorizadas, 2 anuladas, 3 NC). Neto fiscal (todas
las facturas − NC): **neto 29.181.991,84 · IVA 6.128.218,28 · percepción
794.920,91 · total 36.105.131,03**. La exportación nueva, corrida en
producción sobre ese período, tiene que dar lo mismo.

**Neto e IVA no se guardan** en `comprobantes`: solo `total_centavos` (con la
percepción incluida) y `tributos` (la lista de percepciones). Se derivan de
`comprobante_items.subtotal_centavos` (con IVA) renglón por renglón, que es
como los calcula `calcular()` al emitir. Los comprobantes anteriores a la
migración `0010` no tienen renglones: para esos, el subtotal con IVA es
`total − percepciones`, tomado como un único renglón.

## Mapa del código actual

| Qué | Dónde |
| --- | --- |
| Inicio de Facturación: filtros, totales, lista | [app/(admin)/admin/(panel)/facturacion/page.tsx](../../app/(admin)/admin/(panel)/facturacion/page.tsx) |
| Etiquetas de estado, documento del receptor | [facturacion/tabla-comprobantes.tsx](../../app/(admin)/admin/(panel)/facturacion/tabla-comprobantes.tsx) (`ESTADOS`, `documentoReceptor`) |
| Cuentas de una venta, `netoDeConIva`, tipo `Percepcion` | [lib/facturacion/calculo.ts](../../lib/facturacion/calculo.ts) |
| Schema `comprobantes` y `comprobante_items` | [lib/db/schema.ts](../../lib/db/schema.ts) |
| Autorización de Facturación | `requireFacturacion()` en [lib/auth/index.ts](../../lib/auth/index.ts) |
| Formato de plata y fechas | `formatARS`, `formatFecha`, `hoyEnArgentina` en [lib/format.ts](../../lib/format.ts) |
| CUIT con guiones | `formatCuit` en [lib/facturacion/cuit.ts](../../lib/facturacion/cuit.ts) |
| Prueba offline de facturación | [scripts/prueba-facturacion.ts](../../scripts/prueba-facturacion.ts) (`npm run prueba:facturacion`) |
| Paquetes fuera del bundle | `serverExternalPackages` en [next.config.mjs](../../next.config.mjs) |

## Decisiones ya tomadas (NO volver a preguntar)

1. **Excel (`.xlsx`), no CSV.** En un Excel configurado en castellano, el CSV
   abre mal los decimales y las columnas, y el archivo va al contador.
   Librería: `exceljs`, solo en el servidor.
2. **La exportación baja lo filtrado en pantalla**: mismos parámetros de URL
   (`desde`, `hasta`, `q`, `tipo`, `letra`, `estado`, `origen`). No hay una
   pantalla de "reportes" aparte.
3. **El neto y el IVA se calculan, no se guardan.** Sin migración. Una sola
   regla, la de `calculo.ts`, aplicada a los renglones. Si un día hace falta
   el número exacto que imprimió Facturante, se agregan columnas al emitir:
   es otra iteración.
4. **Una fila por comprobante, las NC en positivo** y marcadas, igual que en
   la base. El resumen va al pie y sigue el mismo criterio que los totales de
   la pantalla: lo facturado son las facturas `autorizado` + `anulado` (una
   anulada se emitió igual), y se le restan las NC `autorizado`.
5. **El resumen del Excel va con fórmulas** (`SUMIFS`), así se recalcula si el
   contador edita una fila. Las fórmulas se escriben con el resultado
   precalculado, para que se vea bien en visores que no recalculan.
6. **Sin tope de filas** en la exportación (la pantalla corta en 300). Un
   período de un año son unos pocos miles de filas: entra sin problemas.
7. **Totales de pantalla sobre todo el período**, no sobre las filas
   visibles, como ya hace hoy el total.

## Fuera de alcance

- El formato del **Libro IVA Digital** de ARCA (texto de ancho fijo).
- Exportar presupuestos, recibos o cobros de MP.
- Guardar neto e IVA en columnas, o cualquier cambio de schema.
- Mandar el archivo por mail.

---

## Archivos

- **Crear** `app/(admin)/admin/(panel)/facturacion/filtros.ts`: lee y valida
  los `searchParams` y devuelve el `where` de Drizzle y los valores elegidos.
  Hoy esa lógica está dentro de `page.tsx`. Sale a un archivo aparte porque
  la usan la página y la exportación, y tienen que filtrar igual.
- **Crear** `lib/facturacion/desglose.ts`: función pura
  `desglosar(comprobante, items) → { netoCentavos, ivaCentavos, percepcionCentavos, totalCentavos }`
  y `resumir(filas)` con el criterio de la decisión 4. No importa nada de `@/`,
  igual que `calculo.ts`, para poder probarla en `prueba-facturacion.ts`.
- **Crear** `lib/facturacion/consultas.ts` (o dentro de `filtros.ts` si queda
  chico): `comprobantesConDesglose(where)`, que trae los comprobantes y sus
  renglones en dos queries (`inArray` sobre los ids) y los junta.
- **Crear** `app/(admin)/admin/(panel)/facturacion/exportar/route.ts`: `GET`,
  `requireFacturacion()`, filtros, consulta y `.xlsx`. Nombre del archivo:
  `comprobantes-<desde>_<hasta>.xlsx`.
- **Crear** `lib/facturacion/excel.ts`: arma el libro con `exceljs` a partir
  de las filas ya desglosadas. Aparte del route para poder probarlo sin
  servidor.
- **Modificar** `facturacion/page.tsx`: usa `filtros.ts`, suma el botón
  «Descargar Excel» y los totales de Neto, IVA y Percepción.
- **Modificar** `next.config.mjs`: `exceljs` en `serverExternalPackages`.
- **Modificar** `package.json`: dependencia `exceljs`.
- **Modificar** `scripts/prueba-facturacion.ts`: casos de `desglosar` y `resumir`.
- **Modificar** `docs/ARQUITECTURA.md`: una línea sobre la exportación.

---

## Tarea 1: Filtros compartidos

**Archivos:** crear `facturacion/filtros.ts`, modificar `facturacion/page.tsx`

- [ ] **Paso 1**: mover a `filtros.ts` `esDia`, `inicioDelDia`, `TIPOS`,
      `ORIGENES`, `elegido`, la lectura de parámetros (con los defaults: hasta
      = hoy, desde = 30 días antes) y el armado del `and(...)`. Exportar
      `leerFiltros(params) → { desde, hasta, busqueda, tipo, letra, estado, origen, filtrando, where }`.
- [ ] **Paso 2**: `page.tsx` usa `leerFiltros`. El comportamiento no cambia.
- [ ] **Verificar**: `npx tsc --noEmit` en verde. En `:3003`, la lista y los
      totales dan lo mismo que en `main` para el mismo período y filtros
      (probar al menos período solo, búsqueda por CUIT y tipo = NC).

## Tarea 2: Desglose neto / IVA / percepción

**Archivos:** crear `lib/facturacion/desglose.ts` y `consultas.ts`, modificar `scripts/prueba-facturacion.ts`

- [ ] **Paso 1**: `desglosar`. La percepción es la suma de `tributos[].montoCentavos`
      (`0` si es `null`). Con renglones: `neto = Σ netoDeConIva(subtotal)`,
      `iva = Σ subtotal − neto`. Sin renglones: un único renglón con
      `total − percepción`. Devuelve también `descuadre: boolean`, que es
      `Σ subtotal + percepción ≠ total`. No debería pasar, pero si pasa se
      tiene que ver.
- [ ] **Paso 2**: `resumir(filas)` → facturado (autorizadas + anuladas), NC
      autorizadas y neto fiscal, cada uno con neto, IVA, percepción y total.
- [ ] **Paso 3**: `comprobantesConDesglose(where)`: comprobantes ordenados
      por `fecha, numero_completo, created_at` y renglones con
      `inArray(comprobanteItems.comprobanteId, ids)`. Ojo: si `ids` está
      vacío, no se consulta.
- [ ] **Paso 4**: casos en `prueba-facturacion.ts`: factura A con percepción
      y dos renglones, B sin percepción, comprobante sin renglones, NC, y un
      `resumir` con una anulada y su NC que da neto fiscal 0 para ese par.
- [ ] **Verificar**: `npx tsc --noEmit` y `npm run prueba:facturacion` en verde.

## Tarea 3: Exportar a Excel

**Archivos:** crear `lib/facturacion/excel.ts` y `facturacion/exportar/route.ts`, modificar `next.config.mjs`, `package.json`

- [ ] **Paso 1**: `npm install exceljs` y sumarlo a `serverExternalPackages`.
- [ ] **Paso 2**: `excel.ts`, con la hoja "Comprobantes":
      - título y período en las primeras filas, y una línea de filtros si hay
        alguno;
      - columnas: Número · Fecha (fecha real, `dd/mm/aaaa`) · Tipo · Letra ·
        Estado (`ESTADOS`) · Tipo doc · CUIT / Doc (sin guiones, como lo pide
        ARCA; "Consumidor final" si es `ninguno`) · Receptor · Importe neto ·
        IVA · Percepción 3% · Total;
      - importes en pesos con `#,##0.00`, fuente Arial, encabezado fijo y
        autofiltro, y en rojo las NC y las anuladas;
      - al pie, el resumen con `SUMIFS` y el resultado precalculado, y las
        notas: "neto = importe con IVA ÷ 1,21, por renglón; puede diferir en
        centavos del PDF".
      `ESTADOS` vive en un `.tsx`: moverlo a un `.ts` (por ejemplo
      `facturacion/estados.ts`) para no importar un componente desde el route.
- [ ] **Paso 3**: `route.ts`, con `GET` y `export const runtime = "nodejs"`.
      Llama a `requireFacturacion()`, después a `leerFiltros` (con los
      `searchParams` de la URL), después a `comprobantesConDesglose`, y arma
      el libro. Responde con
      `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
      `Content-Disposition: attachment; filename="comprobantes-<desde>_<hasta>.xlsx"`
      y `Cache-Control: no-store`. Sin sesión, `requireFacturacion` redirige
      al login. Comprobar que en un Route Handler hace lo mismo.
- [ ] **Verificar**: `npx tsc --noEmit`. En `:3003`, abrir
      `/admin/facturacion/exportar?desde=…&hasta=…`: baja el archivo, abre en
      Excel sin aviso de reparación, y las filas coinciden con la lista. Con
      un `editor` (sin Facturación), no baja nada.

## Tarea 4: Botón y totales en la pantalla

**Archivos:** modificar `facturacion/page.tsx`

- [ ] **Paso 1**: botón «Descargar Excel» en la barra del período. Es un `<a>`
      a `/admin/facturacion/exportar?<los mismos params>` con `download`, y
      clases `btn btnSmall`.
- [ ] **Paso 2**: totales. Se suman Neto, IVA y Percepción del neto fiscal
      del período, con `resumir` sobre `comprobantesConDesglose(where)`. Los
      totales de hoy (Facturado, NC, Neto) quedan, y "Neto" pasa a llamarse
      "Total neto" para no confundirlo con el importe neto. La consulta de
      totales en SQL de hoy se puede reemplazar por esta, si da lo mismo.
- [ ] **Verificar**: en `:3003` y en mobile, la barra no se rompe y los
      totales coinciden con el resumen del Excel del mismo período.

---

## Migraciones

No toca `lib/db/schema.ts`.

## Cierre

- [ ] `npx tsc --noEmit`
- [ ] `npm run prueba:facturacion`
- [ ] `npm run build` (con el dev bajado: ver `tasks/lessons.md`)
- [ ] Probado a mano en `:3003`
- [ ] PR mergeado a `main` y deploy
- [ ] **En producción**: exportar 01/11–15/11/2026 y comparar contra los
      números de referencia del Contexto (28 filas, total neto fiscal
      36.105.131,03)
- [ ] `docs/ARQUITECTURA.md` actualizado
- [ ] Review abajo y archivar el plan

## Review

_(Qué se hizo, qué cambió respecto del plan y por qué, qué quedó pendiente.)_
