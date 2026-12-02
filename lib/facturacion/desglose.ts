import { netoDeConIva, type Percepcion } from "./calculo.ts";

/**
 * Neto, IVA y percepción de un comprobante ya emitido. No se guardan: la base
 * tiene el total (con la percepción adentro), la lista de percepciones y los
 * renglones con IVA. Se derivan con la misma regla que usa `calcular()` al
 * emitir —neto por renglón, redondeado al centavo—, así que coinciden con lo
 * que se mandó salvo algún centavo de redondeo de Facturante en el PDF.
 *
 * Sin imports de `@/`, igual que `calculo.ts`: la prueba offline lo corre con
 * Node pelado.
 */

export interface Montos {
  netoCentavos: number;
  ivaCentavos: number;
  percepcionCentavos: number;
  totalCentavos: number;
}

export interface Desglose extends Montos {
  /** Los renglones más la percepción no dan el total. No debería pasar; si
   *  pasa, el neto de esa fila no es confiable y se tiene que ver. */
  descuadre: boolean;
}

export function desglosar(
  c: { totalCentavos: number; tributos: Percepcion[] | null },
  renglones: { subtotalCentavos: number }[],
): Desglose {
  const percepcion = (c.tributos ?? []).reduce((s, t) => s + t.montoCentavos, 0);
  // Los comprobantes de antes de la migración 0010 no tienen renglones: lo
  // que no es percepción se toma como un único renglón con IVA.
  const subtotales = renglones.length
    ? renglones.map((r) => r.subtotalCentavos)
    : [c.totalCentavos - percepcion];
  const conIva = subtotales.reduce((s, x) => s + x, 0);
  const neto = subtotales.reduce((s, x) => s + netoDeConIva(x), 0);
  return {
    netoCentavos: neto,
    ivaCentavos: conIva - neto,
    percepcionCentavos: percepcion,
    totalCentavos: c.totalCentavos,
    descuadre: conIva + percepcion !== c.totalCentavos,
  };
}

const cero = (): Montos => ({
  netoCentavos: 0,
  ivaCentavos: 0,
  percepcionCentavos: 0,
  totalCentavos: 0,
});

const sumar = (a: Montos, b: Montos): Montos => ({
  netoCentavos: a.netoCentavos + b.netoCentavos,
  ivaCentavos: a.ivaCentavos + b.ivaCentavos,
  percepcionCentavos: a.percepcionCentavos + b.percepcionCentavos,
  totalCentavos: a.totalCentavos + b.totalCentavos,
});

const restar = (a: Montos, b: Montos): Montos => ({
  netoCentavos: a.netoCentavos - b.netoCentavos,
  ivaCentavos: a.ivaCentavos - b.ivaCentavos,
  percepcionCentavos: a.percepcionCentavos - b.percepcionCentavos,
  totalCentavos: a.totalCentavos - b.totalCentavos,
});

/** Una factura anulada se emitió igual: cuenta en lo facturado, y su NC la
 *  descuenta. Las rechazadas, fallidas o en curso no existen para ARCA. */
export const cuentaComoFacturado = (c: { tipo: string; estado: string }) =>
  c.tipo === "factura" && (c.estado === "autorizado" || c.estado === "anulado");
export const cuentaComoNotaCredito = (c: { tipo: string; estado: string }) =>
  c.tipo === "nota_credito" && c.estado === "autorizado";

export interface Resumen {
  facturado: Montos;
  notasCredito: Montos;
  /** Lo facturado menos las NC: lo que se le pasa al contador. */
  neto: Montos;
}

export function resumir(filas: ({ tipo: string; estado: string } & Montos)[]): Resumen {
  let facturado = cero();
  let notasCredito = cero();
  for (const f of filas) {
    if (cuentaComoFacturado(f)) facturado = sumar(facturado, f);
    else if (cuentaComoNotaCredito(f)) notasCredito = sumar(notasCredito, f);
  }
  return { facturado, notasCredito, neto: restar(facturado, notasCredito) };
}
