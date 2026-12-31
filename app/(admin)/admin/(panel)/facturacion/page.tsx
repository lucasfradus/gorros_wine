import Link from "next/link";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { comprobantes, comprobanteEstado } from "@/lib/db/schema";
import { requireFacturacion } from "@/lib/auth";
import { comprobantesConDesglose } from "@/lib/facturacion/consultas";
import { resumir } from "@/lib/facturacion/desglose";
import { formatARS } from "@/lib/format";
import { AutoRefresh } from "./auto-refresh";
import { ESTADOS } from "./estados";
import { ORIGENES, PERCEPCIONES, TIPOS, leerFiltros, type ParamsFiltros } from "./filtros";
import { ListaComprobantes } from "./lista-comprobantes";
import styles from "../../admin.module.css";
import propios from "./facturacion.module.css";

export const metadata = { title: "Facturación" };

/** Tope de filas: con un período razonable no se llega, y si se llega, la
 *  página sigue respondiendo rápido. */
const TOPE = 300;

/**
 * El inicio de Facturación: todo lo emitido, manual o de un cobro de MP. Es lo
 * que se mira todos los días. Los cobros de MP, los presupuestos y la cuenta de
 * MP tienen su lugar en el menú.
 */
export default async function FacturacionPage({
  searchParams,
}: {
  searchParams: Promise<ParamsFiltros>;
}) {
  await requireFacturacion();
  const {
    desde,
    hasta,
    busqueda,
    tipo,
    letra,
    estado,
    origen,
    percepcion,
    filtrando,
    where,
    query,
  } = leerFiltros(await searchParams);

  // Los totales salen del período entero, no de las filas que se muestran:
  // pasado el TOPE darían de menos. Y con el mismo desglose que el Excel, así
  // la pantalla y el archivo dicen lo mismo.
  const [filas, periodo] = await Promise.all([
    db
      .select()
      .from(comprobantes)
      .where(where)
      .orderBy(desc(comprobantes.fecha), desc(comprobantes.createdAt))
      .limit(TOPE),
    comprobantesConDesglose(where),
  ]);
  const { facturado, notasCredito, neto } = resumir(periodo);
  const conProblema = periodo.filter((c) => c.estado === "error").length;

  return (
    <div className={styles.anchoCompleto}>
      <AutoRefresh activo={filas.some((c) => c.estado === "pendiente" || c.estado === "en_proceso")} />
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Facturación</h1>
          <p className={styles.pageSub}>Todo lo emitido: facturas y notas de crédito.</p>
        </div>
        <div className={styles.btnRow}>
          <Link
            href="/admin/facturacion/manual"
            className={`${styles.btn} ${styles.btnSmall} ${styles.btnPrimary}`}
          >
            Nueva factura
          </Link>
          {/* Un <a> y no un Link: es una descarga, no una navegación. */}
          <a
            href={`/admin/facturacion/exportar?${query}`}
            download
            className={`${styles.btn} ${styles.btnSmall}`}
          >
            Descargar Excel
          </a>
        </div>
      </div>

      <form className={propios.periodo}>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Desde</span>
          <input type="date" name="desde" defaultValue={desde} className={styles.input} />
        </label>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Hasta</span>
          <input type="date" name="hasta" defaultValue={hasta} className={styles.input} />
        </label>
        <label className={`${propios.syncCampo} ${propios.campoAncho}`}>
          <span className={styles.label}>Buscar</span>
          <input
            type="search"
            name="q"
            defaultValue={busqueda}
            placeholder="Nombre, CUIT/DNI o número"
            className={styles.input}
          />
        </label>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Tipo</span>
          <select name="tipo" defaultValue={tipo ?? ""} className={styles.select}>
            <option value="">Todos</option>
            {(Object.keys(TIPOS) as (keyof typeof TIPOS)[]).map((t) => (
              <option key={t} value={t}>
                {TIPOS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Letra</span>
          <select name="letra" defaultValue={letra ?? ""} className={styles.select}>
            <option value="">Todas</option>
            <option value="A">A</option>
            <option value="B">B</option>
          </select>
        </label>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Estado</span>
          <select name="estado" defaultValue={estado ?? ""} className={styles.select}>
            <option value="">Todos</option>
            {comprobanteEstado.enumValues.map((e) => (
              <option key={e} value={e}>
                {ESTADOS[e]}
              </option>
            ))}
          </select>
        </label>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Origen</span>
          <select name="origen" defaultValue={origen ?? ""} className={styles.select}>
            <option value="">Todos</option>
            {(Object.keys(ORIGENES) as (keyof typeof ORIGENES)[]).map((o) => (
              <option key={o} value={o}>
                {ORIGENES[o]}
              </option>
            ))}
          </select>
        </label>
        <label className={propios.syncCampo}>
          <span className={styles.label}>Percepción</span>
          <select name="percepcion" defaultValue={percepcion ?? ""} className={styles.select}>
            <option value="">Todas</option>
            {(Object.keys(PERCEPCIONES) as (keyof typeof PERCEPCIONES)[]).map((p) => (
              <option key={p} value={p}>
                {PERCEPCIONES[p]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={`${styles.btn} ${styles.btnSmall}`}>
          Ver
        </button>
        {filtrando ? (
          <Link
            href={`/admin/facturacion?${new URLSearchParams({ desde, hasta })}`}
            className={`${styles.btn} ${styles.btnSmall}`}
          >
            Limpiar
          </Link>
        ) : null}
      </form>

      <p className={propios.totales}>
        <span>
          Facturado <strong>{formatARS(facturado.totalCentavos)}</strong>
        </span>
        <span>
          Notas de crédito <strong>{formatARS(-notasCredito.totalCentavos)}</strong>
        </span>
        <span>
          Total neto <strong>{formatARS(neto.totalCentavos)}</strong>
        </span>
        <span>
          Importe neto <strong>{formatARS(neto.netoCentavos)}</strong>
        </span>
        <span>
          IVA <strong>{formatARS(neto.ivaCentavos)}</strong>
        </span>
        <span>
          Percepción <strong>{formatARS(neto.percepcionCentavos)}</strong>
        </span>
        {conProblema > 0 && estado !== "error" ? (
          <Link
            href={`/admin/facturacion?${new URLSearchParams({ desde, hasta, estado: "error" })}`}
            className={propios.error}
          >
            {conProblema === 1 ? "1 no se emitió" : `${conProblema} no se emitieron`}
          </Link>
        ) : null}
      </p>

      <section className={`${styles.card} ${styles.cardTight}`}>
        {filas.length === 0 ? (
          <p className={styles.empty}>
            {filtrando
              ? "Nada coincide con esa búsqueda en el período."
              : "No se emitió nada en este período."}
          </p>
        ) : (
          <ListaComprobantes comps={filas} />
        )}
      </section>
      {filas.length === TOPE ? (
        <p className={styles.hint}>
          Se muestran los {TOPE} más recientes. Achicá las fechas para ver el resto.
        </p>
      ) : null}
    </div>
  );
}
