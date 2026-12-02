import ExcelJS from "exceljs";
import type { Desglose } from "./desglose";

/**
 * El Excel de comprobantes que va al contador. Aparte del route para poder
 * armarlo sin servidor ni sesión.
 *
 * `.xlsx` y no CSV: en un Excel en castellano el CSV abre con los decimales y
 * las columnas mal, y del otro lado no hay nadie para arreglarlo.
 */

export interface FilaExcel extends Desglose {
  fecha: string;
  numeroCompleto: string | null;
  tipo: "factura" | "nota_credito";
  letra: string;
  /** Ya en texto ("Autorizado", "Anulada"…): el resumen filtra por esto. */
  estadoTexto: string;
  esFacturado: boolean;
  esNotaCredito: boolean;
  receptorDocTipo: string;
  receptorDocNumero: string;
  receptorNombre: string | null;
}

const TIPO = { factura: "Factura", nota_credito: "Nota de crédito" } as const;
const FUENTE = "Arial";
const PESOS = "#,##0.00";
const ROJO = "FFC00000";

const pesos = (centavos: number) => centavos / 100;
const dia = (fecha: string) => fecha.split("-").reverse().join("/");
// Medianoche UTC: exceljs pasa la fecha a número de serie por UTC, y con la
// hora local de Buenos Aires el día quedaría corrido.
const fechaExcel = (fecha: string) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};

export async function armarExcel(datos: {
  desde: string;
  hasta: string;
  /** Los filtros aplicados, en texto. Vacío si no hay. */
  filtros: string;
  filas: FilaExcel[];
}): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Gorros Wine";
  libro.created = new Date();
  // Que Excel recalcule al abrir: exceljs no guarda el resultado precalculado
  // cuando da 0, y esa celda se vería vacía hasta tocar algo.
  libro.calcProperties.fullCalcOnLoad = true;

  const ENCABEZADO = 5;
  const hoja = libro.addWorksheet("Comprobantes", {
    views: [{ state: "frozen", ySplit: ENCABEZADO }],
  });

  const conDescuadre = datos.filas.some((f) => f.descuadre);
  const columnas = [
    { titulo: "Número", ancho: 20 },
    { titulo: "Fecha", ancho: 12 },
    { titulo: "Tipo", ancho: 16 },
    { titulo: "Letra", ancho: 7 },
    { titulo: "Estado", ancho: 13 },
    { titulo: "Tipo doc", ancho: 9 },
    { titulo: "CUIT / Doc", ancho: 16 },
    { titulo: "Receptor", ancho: 34 },
    { titulo: "Importe neto", ancho: 15 },
    { titulo: "IVA", ancho: 14 },
    { titulo: "Percepción 3%", ancho: 15 },
    { titulo: "Total", ancho: 15 },
    ...(conDescuadre ? [{ titulo: "Observación", ancho: 40 }] : []),
  ];
  hoja.columns = columnas.map((c) => ({ width: c.ancho }));

  hoja.getCell("A1").value = "Comprobantes emitidos";
  hoja.getCell("A1").font = { name: FUENTE, bold: true, size: 14 };
  hoja.getCell("A2").value = `Período: ${dia(datos.desde)} al ${dia(datos.hasta)}`;
  if (datos.filtros) hoja.getCell("A3").value = `Filtros: ${datos.filtros}`;

  const encabezado = hoja.getRow(ENCABEZADO);
  encabezado.values = columnas.map((c) => c.titulo);
  encabezado.font = { name: FUENTE, bold: true };
  encabezado.eachCell((celda) => {
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7E6E6" } };
    celda.border = { bottom: { style: "thin" } };
  });

  for (const f of datos.filas) {
    const fila = hoja.addRow([
      f.numeroCompleto ?? "(sin número)",
      fechaExcel(f.fecha),
      TIPO[f.tipo],
      f.letra,
      f.estadoTexto,
      f.receptorDocTipo === "ninguno" ? "—" : f.receptorDocTipo.toUpperCase(),
      // Sin guiones, como lo pide ARCA, y como texto: un CUIT como número se
      // muestra en notación científica.
      f.receptorDocTipo === "ninguno" ? "Consumidor final" : f.receptorDocNumero,
      f.receptorNombre ?? "Consumidor final",
      pesos(f.netoCentavos),
      pesos(f.ivaCentavos),
      pesos(f.percepcionCentavos),
      pesos(f.totalCentavos),
      ...(conDescuadre
        ? [f.descuadre ? "Revisar: los renglones no suman el total" : ""]
        : []),
    ]);
    fila.getCell(2).numFmt = "dd/mm/yyyy";
    // Lo que resta o lo que no vale, en rojo: el contador lo ve de un vistazo.
    if (f.tipo === "nota_credito" || f.estadoTexto === "Anulada") {
      fila.font = { name: FUENTE, color: { argb: ROJO } };
    }
  }

  const primera = ENCABEZADO + 1;
  const ultima = ENCABEZADO + Math.max(datos.filas.length, 1);
  hoja.autoFilter = {
    from: { row: ENCABEZADO, column: 1 },
    to: { row: ENCABEZADO + datos.filas.length, column: columnas.length },
  };

  // El resumen con fórmulas, para que se recalcule si el contador corrige una
  // fila. Cada fórmula lleva su resultado ya calculado: hay visores (el de
  // Gmail, el del celular) que no recalculan y mostrarían ceros.
  const sumar = (filas: FilaExcel[], campo: keyof Desglose) =>
    pesos(filas.reduce((s, f) => s + (f[campo] as number), 0));
  const facturadas = datos.filas.filter((f) => f.esFacturado);
  const notas = datos.filas.filter((f) => f.esNotaCredito);
  const MONTOS: [string, keyof Desglose][] = [
    ["I", "netoCentavos"],
    ["J", "ivaCentavos"],
    ["K", "percepcionCentavos"],
    ["L", "totalCentavos"],
  ];
  const rango = (col: string) => `${col}${primera}:${col}${ultima}`;
  const sumifs = (col: string, tipo: string, estado: string) =>
    `SUMIFS(${rango(col)},${rango("C")},"${tipo}",${rango("E")},"${estado}")`;

  let r = ultima + 2;
  hoja.getCell(`H${r}`).value = "Resumen";
  hoja.getCell(`H${r}`).font = { name: FUENTE, bold: true };
  const filaFacturado = ++r;
  const filaNotas = ++r;
  const filaNeto = ++r;
  hoja.getCell(`H${filaFacturado}`).value = "Facturado (autorizadas y anuladas)";
  hoja.getCell(`H${filaNotas}`).value = "Notas de crédito";
  hoja.getCell(`H${filaNeto}`).value = "Neto fiscal del período";
  for (const [col, campo] of MONTOS) {
    const facturado = sumar(facturadas, campo);
    const acreditado = sumar(notas, campo);
    hoja.getCell(`${col}${filaFacturado}`).value = {
      formula: `${sumifs(col, TIPO.factura, "Autorizado")}+${sumifs(col, TIPO.factura, "Anulada")}`,
      result: facturado,
    };
    hoja.getCell(`${col}${filaNotas}`).value = {
      formula: sumifs(col, TIPO.nota_credito, "Autorizado"),
      result: acreditado,
    };
    hoja.getCell(`${col}${filaNeto}`).value = {
      formula: `${col}${filaFacturado}-${col}${filaNotas}`,
      result: Math.round((facturado - acreditado) * 100) / 100,
    };
  }
  hoja.getRow(filaNeto).font = { name: FUENTE, bold: true };
  hoja.getCell(`H${filaNeto}`).border = { top: { style: "thin" } };
  for (const [col] of MONTOS) hoja.getCell(`${col}${filaNeto}`).border = { top: { style: "thin" } };

  r = filaNeto + 2;
  for (const nota of [
    "Las notas de crédito figuran en positivo; el resumen las resta.",
    "Una factura anulada se emitió igual: cuenta en lo facturado y su nota de crédito la descuenta.",
    "Importe neto = importe con IVA ÷ 1,21, por renglón. Puede diferir en centavos del PDF.",
  ]) {
    hoja.getCell(`A${r++}`).value = nota;
  }

  // Formato al final, sobre todo lo escrito: Arial en todas las celdas
  // (respetando negrita y color) y pesos en las columnas de importes.
  hoja.eachRow((fila, n) => {
    fila.eachCell((celda, c) => {
      celda.font = { ...celda.font, name: FUENTE };
      if (n >= primera && c >= 9 && c <= 12) celda.numFmt = PESOS;
    });
  });

  return Buffer.from(await libro.xlsx.writeBuffer());
}
