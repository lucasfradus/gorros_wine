import { asc, inArray, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { comprobanteItems, comprobantes } from "@/lib/db/schema";
import { desglosar } from "./desglose";

/**
 * Los comprobantes de un filtro con su neto, IVA y percepción, sin tope de
 * filas: la exportación baja el período entero y los totales de la pantalla
 * tienen que ser los del período, no los de las filas visibles.
 *
 * Sólo las columnas que hacen falta: los `request_payload`/`response_payload`
 * pesan, y con un año de comprobantes se nota.
 */
export async function comprobantesConDesglose(where: SQL | undefined) {
  const [filas, renglones] = await Promise.all([
    db
      .select({
        id: comprobantes.id,
        fecha: comprobantes.fecha,
        numeroCompleto: comprobantes.numeroCompleto,
        tipo: comprobantes.tipo,
        letra: comprobantes.letra,
        estado: comprobantes.estado,
        receptorDocTipo: comprobantes.receptorDocTipo,
        receptorDocNumero: comprobantes.receptorDocNumero,
        receptorNombre: comprobantes.receptorNombre,
        totalCentavos: comprobantes.totalCentavos,
        tributos: comprobantes.tributos,
      })
      .from(comprobantes)
      .where(where)
      .orderBy(asc(comprobantes.fecha), asc(comprobantes.numeroCompleto), asc(comprobantes.createdAt)),
    // Subconsulta y no una lista de ids: con un año entero serían miles de
    // parámetros, y así va en paralelo con la otra.
    db
      .select({
        comprobanteId: comprobanteItems.comprobanteId,
        subtotalCentavos: comprobanteItems.subtotalCentavos,
      })
      .from(comprobanteItems)
      .where(
        inArray(
          comprobanteItems.comprobanteId,
          db.select({ id: comprobantes.id }).from(comprobantes).where(where),
        ),
      ),
  ]);

  const porComprobante = new Map<string, { subtotalCentavos: number }[]>();
  for (const r of renglones) {
    const lista = porComprobante.get(r.comprobanteId) ?? [];
    lista.push(r);
    porComprobante.set(r.comprobanteId, lista);
  }

  return filas.map((c) => ({ ...c, ...desglosar(c, porComprobante.get(c.id) ?? []) }));
}

export type ComprobanteConDesglose = Awaited<ReturnType<typeof comprobantesConDesglose>>[number];
