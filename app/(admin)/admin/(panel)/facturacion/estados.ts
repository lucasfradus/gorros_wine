import type { Comprobante } from "@/lib/db/schema";

/** En un `.ts` y no junto a la tabla: lo usa también la exportación a Excel,
 *  que es un Route Handler y no tiene por qué cargar componentes. */
export const ESTADOS: Record<Comprobante["estado"], string> = {
  pendiente: "Enviando…",
  en_proceso: "Emitiendo…",
  autorizado: "Autorizado",
  rechazado: "Rechazado",
  error: "No se emitió",
  anulado: "Anulada",
};
