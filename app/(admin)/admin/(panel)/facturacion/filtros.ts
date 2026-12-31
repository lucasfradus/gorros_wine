import { and, eq, gte, ilike, isNotNull, isNull, lte, or } from "drizzle-orm";
import { comprobantes, comprobanteEstado } from "@/lib/db/schema";
import { hoyEnArgentina } from "@/lib/format";

/**
 * Los filtros del inicio de Facturación, aparte de la página porque los usa
 * también la exportación a Excel: el archivo tiene que traer exactamente lo
 * que se ve en pantalla, y dos copias de esta lógica terminarían filtrando
 * distinto.
 */

const DIA = 24 * 60 * 60 * 1000;
// Con formato y además fecha real: "2026-13-45" daría Invalid Date y la
// consulta reventaría.
const esDia = (v?: string): v is string =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
/** Medianoche de Buenos Aires (UTC-3 todo el año). */
const inicioDelDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

export const TIPOS = { factura: "Facturas", nota_credito: "Notas de crédito" } as const;
export const ORIGENES = { manual: "Manuales", mp: "De Mercado Pago" } as const;
export const PERCEPCIONES = { con: "Con percepción", sin: "Sin percepción" } as const;
const elegido = <T extends string>(opciones: Record<T, string>, v?: string) =>
  v !== undefined && v in opciones ? (v as T) : undefined;

export type ParamsFiltros = Partial<
  Record<"desde" | "hasta" | "q" | "tipo" | "letra" | "estado" | "origen" | "percepcion", string>
>;

export function leerFiltros(params: ParamsFiltros) {
  const hoy = hoyEnArgentina();
  const hasta = esDia(params.hasta) ? params.hasta : hoy;
  const desde = esDia(params.desde)
    ? params.desde
    : new Date(inicioDelDia(hoy).getTime() - 30 * DIA + 3 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
  const busqueda = params.q?.trim() ?? "";
  const tipo = elegido(TIPOS, params.tipo);
  const origen = elegido(ORIGENES, params.origen);
  const percepcion = elegido(PERCEPCIONES, params.percepcion);
  const letra = params.letra === "A" || params.letra === "B" ? params.letra : undefined;
  const estado = comprobanteEstado.enumValues.find((e) => e === params.estado);

  // % y _ son comodines de LIKE: tipeados, se buscan tal cual.
  const patron = `%${busqueda.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  // El documento se guarda en dígitos: "20-1234" busca "201234".
  const digitos = busqueda.replace(/\D/g, "");
  const where = and(
    // Por la fecha fiscal, la impresa: una factura fechada ayer es de ayer
    // aunque se haya cargado hoy.
    gte(comprobantes.fecha, desde),
    lte(comprobantes.fecha, hasta),
    busqueda
      ? or(
          ilike(comprobantes.receptorNombre, patron),
          ilike(comprobantes.numeroCompleto, patron),
          digitos.length >= 3 ? ilike(comprobantes.receptorDocNumero, `%${digitos}%`) : undefined,
        )
      : undefined,
    tipo ? eq(comprobantes.tipo, tipo) : undefined,
    letra ? eq(comprobantes.letra, letra) : undefined,
    estado ? eq(comprobantes.estado, estado) : undefined,
    origen === "manual" ? isNull(comprobantes.movimientoId) : undefined,
    origen === "mp" ? isNotNull(comprobantes.movimientoId) : undefined,
    // Alcanza con el null: al emitir, sin percepciones no se guarda una lista
    // vacía. La nota de crédito copia las de su factura y también entra.
    percepcion === "con" ? isNotNull(comprobantes.tributos) : undefined,
    percepcion === "sin" ? isNull(comprobantes.tributos) : undefined,
  );

  // Lo elegido, de vuelta como query string: el link de la exportación lleva
  // los mismos filtros que la pantalla, ya validados.
  const query = new URLSearchParams({ desde, hasta });
  if (busqueda) query.set("q", busqueda);
  if (tipo) query.set("tipo", tipo);
  if (letra) query.set("letra", letra);
  if (estado) query.set("estado", estado);
  if (origen) query.set("origen", origen);
  if (percepcion) query.set("percepcion", percepcion);

  return {
    desde,
    hasta,
    busqueda,
    tipo,
    letra,
    estado,
    origen,
    percepcion,
    filtrando: !!(busqueda || tipo || letra || estado || origen || percepcion),
    where,
    query,
  };
}

export type Filtros = ReturnType<typeof leerFiltros>;
