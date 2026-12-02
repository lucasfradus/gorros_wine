# Plan actual

> Este archivo tiene **el** plan en curso, no la lista de todo lo que existe.
> Al cerrar una iteración, su plan se archiva en `docs/planes/` y esto se vacía
> — **menos las secciones de pendientes de abajo, que se arrastran**.
>
> Antes de tocar código: leer `AGENTS.md` (este Next.js y este Drizzle no son
> los del training data) y `tasks/lessons.md`.

**Ordenar Facturación y exportar comprobantes a Excel** — plan para confirmar.
Plan completo: [docs/planes/2026-11-17-exportar-comprobantes.md](../docs/planes/2026-11-17-exportar-comprobantes.md).

Rama `feat/exportar-comprobantes`, worktree `../Gorros-factura-manual` (reusado), puerto `:3003`.

- [x] **Tarea 0** — Menú: sección Cobros (Mercado Pago, Presupuestos y recibos) y Cuenta de MP en Configuración · navegador ✓ (escritorio y 375px)
- [x] **Tarea 1** — Filtros compartidos entre la página y la exportación
- [x] **Tarea 2** — Desglose neto / IVA / percepción (función pura + prueba offline) · `npm run prueba:facturacion` ✓
- [x] **Tarea 3** — Route Handler que baja el `.xlsx` con `exceljs` · sin sesión redirige al login ✓; Excel generado y leído de vuelta ✓
- [x] **Tarea 4** — Botón «Descargar Excel» y totales de Neto, IVA y Percepción · totales = SQL viejo en local (278.339,61 / 205.239,61 / 73.100) ✓
- [ ] **Cierre** — tsc ✓, prueba ✓, build ✓ · navegador ✓ · falta: PR, deploy, y comparar en prod
      el 01/11–15/11 contra la referencia (total neto fiscal 36.105.131,03)

**Facturador con conceptos y forma de factura.**
Plan completo: [docs/planes/2026-11-01-facturador.md](../docs/planes/2026-11-01-facturador.md).

Rama `feat/facturador`, worktree `../Gorros-facturador`, puerto `:3009`.

- [x] **Tarea 1** — El servidor acepta conceptos y exige el total del cobro
- [x] **Tarea 2** — Formulario del cobro con renglones
- [x] **Tarea 3** — Hoja de factura compartida a todo el ancho
- [ ] **Tarea 4** — tsc ✓, prueba offline ✓, build ✓, navegador ✓ · falta: PR, deploy, y B real con dos conceptos más su NC

**Presupuestos y recibos, precio sin IVA y concepto "Productos y Servicios".**
Plan completo: [docs/planes/2026-10-31-presupuestos-y-servicios.md](../docs/planes/2026-10-31-presupuestos-y-servicios.md).

Rama `claude/loving-cori-4f45nc` (sesión en la nube).

- [x] **Tarea 1** — Precio s/IVA y c/IVA enlazados; renglones en un componente compartido
- [x] **Tarea 2** — Presupuestos y recibos: schema, reserva, pantallas, vista imprimible
- [x] **Tarea 3** — Pasar un presupuesto/recibo a factura
- [ ] **Tarea 4** — Concepto 3 (hasta 10 días atrás): código ✓ · contador ✓ · sandbox sin acceso: se prueba con una B real + NC tras el deploy
- [ ] **Cierre** — tsc ✓, prueba offline ✓, build ✓, navegador ✓, ARQUITECTURA ✓ · falta: merge, deploy y B real + NC

**Arreglos de la revisión de #21** (rama `claude/loving-cori-4f45nc`, desde `main`):

- [x] Una factura viva por documento: `comprobantes.documento_id` con índice único
      (migración `0015`, con backfill de `documentos.factura_id`). Una factura que
      revive queda `DUPLICADO`.
- [x] Pasar a factura precarga fecha (corrida al rango de ARCA) y forma de pago.
- [x] El período del servicio arranca en la venta si fue el mes anterior (cobro MP, recibo).
- [x] No se anula un documento con factura viva (también en el servidor).
- [x] "Válido hasta" desde la fecha del presupuesto; "bebida" leída de la base.
- [x] tsc ✓, prueba offline ✓, build ✓, navegador ✓, casos de base ✓ · falta: PR y merge

## Viene de las iteraciones anteriores (sigue pendiente)

- **Padrón de ARCA por CUIT (#20, mergeado)**: archivar el plan con su Review.

- **Facturación y clientes (#19, mergeado y deployado)**: backfill de clientes de
  FA 00015-2 y FA 00015-3 aplicado en producción. Falta confirmar con el
  contador si se puede fechar una factura en el mes anterior.

- **Factura manual (#18, mergeado y deployado)**: primera B manual real emitida
  bien en producción; umbral de la RG 5329 confirmado en $3.000. Falta, si no
  se hizo, probar la NC real sobre esa B. El worktree `../Gorros-factura-manual`
  se reusa para esta iteración.

- **Panel formal (#17, mergeado)**: Review y archivo de
  `docs/planes/2026-10-23-panel-formal.md`, y borrar el worktree
  `../Gorros-panel-formal`.

- **Facturación de MP (#16), pasos contra cuentas reales**: vincular la cuenta
  de MP en producción (registrar la redirect URI
  `https://gorros-wine-production.up.railway.app/api/mercadopago/callback`),
  correr el sync y compararlo con el panel de MP, primera B + NC y primera A
  con centavos + NC A sobre cobros reales, crear el servicio de cron en Railway
  (`node scripts/cron-diario.mjs`, `0 9 * * *`, confirmar antes), probar que un
  `editor` no ve Facturación, Review y archivo de
  `docs/planes/2026-10-23-facturacion-mp.md`, y borrar el worktree
  `../Gorros-facturacion-mp`.

- **Diecinueve bodegas sin logo**: Antucura, De Angeles, Rimapere, Costa &
  Pampa, Altocedro, Abras, Teho, TintoNegro, Matías Riccitelli, Bressia, Manos
  Negras, Codorníu, Tapiz, LTU, Achaval Ferrer, Mil Demonios, Alandes, Fernando
  Dupont y Piatelli. Se agregan desde el panel.
- **Doce carpetas del Drive son portfolios** con varias marcas adentro. Hay que
  decidir qué es bodega y qué es marca antes de cargarlas.
- **`productos.imagen_key` sigue con la forma vieja** (texto con la key, sin
  usar). Cuando el catálogo sume su foto, conviene pasarlo a `jsonb`.
- **Cargar los logos invertidos en producción**: el mismo
  `scripts/_logos-tinta-clara.mjs` apuntando a Railway. Los bytes nuevos hay que
  subirlos, que es lo que el script hace.
- **Los logos originales de los 14 invertidos siguen en el bucket.** Es a
  propósito —son el camino de vuelta— pero nadie los va a limpiar nunca: no hay
  recolector de imágenes huérfanas, y el día que haya, tiene que saber de esto.
- **Unificar el formateo de plata.** Conviven `lib/precio.ts` (catálogo) y
  `formatARS` / `formatUSD` / `importeACentavos` (cuenta corriente). No es sólo
  duplicación: `formatearPrecio` **pierde el signo de los negativos**
  (`-50` → `"$0,50"`), y el dólar se muestra `US$` de un lado y `USD` del otro.
  El detalle y qué conservar de cada uno están en el Review de
  [docs/planes/2026-08-25-clientes-cuenta-corriente.md](../docs/planes/2026-08-25-clientes-cuenta-corriente.md).
  La facturación suma un tercer lugar que muestra plata: usar `formatARS`.
- **De `sin-ventas`**:
  - La columna del footer se sigue llamando **"Tienda"** y lista sólo Club y
    Eventos. Es `footer.tiendaTitulo` en el CMS.
  - El inicio del panel sigue contando los vinos de muestra de `lib/data.ts`.
  - En producción, el texto de los botones del hero y del cierre de Nosotros
    puede estar editado desde el panel: el `original` nuevo no pisa lo guardado.
    Mirarlo después del deploy.

## Sin resolver: la agenda de producción sale vacía

`/eventos` en producción no muestra **ningún** evento. Medido el 2026-09-02:
la página se regenera en runtime (`x-nextjs-cache: HIT` fresco), el `catch` no
loguea error, y aun así renderiza cero filas — la consulta anda y **devuelve
cero eventos publicados**. Es el dato, no el caché ni el código.

**El paso que sigue**: abrir `/admin/eventos` en producción y ver si las cuatro
filas están y con qué `publicado`. Hace falta sesión en el panel; la base de
producción no se consulta desde acá.
