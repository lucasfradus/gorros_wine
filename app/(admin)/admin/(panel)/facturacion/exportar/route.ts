import { requireFacturacion } from "@/lib/auth";
import { comprobantesConDesglose } from "@/lib/facturacion/consultas";
import { cuentaComoFacturado, cuentaComoNotaCredito } from "@/lib/facturacion/desglose";
import { armarExcel } from "@/lib/facturacion/excel";
import { ESTADOS } from "../estados";
import { ORIGENES, PERCEPCIONES, TIPOS, leerFiltros, type ParamsFiltros } from "../filtros";

// exceljs usa streams y Buffer de Node.
export const runtime = "nodejs";

/**
 * Baja en Excel lo mismo que se ve en el inicio de Facturación: los mismos
 * parámetros de URL pasan por los mismos filtros. Sin tope de filas.
 */
export async function GET(request: Request) {
  await requireFacturacion();

  const f = leerFiltros(Object.fromEntries(new URL(request.url).searchParams) as ParamsFiltros);
  const comps = await comprobantesConDesglose(f.where);

  const filtros = [
    f.busqueda && `búsqueda "${f.busqueda}"`,
    f.tipo && TIPOS[f.tipo],
    f.letra && `letra ${f.letra}`,
    f.estado && ESTADOS[f.estado],
    f.origen && ORIGENES[f.origen],
    f.percepcion && PERCEPCIONES[f.percepcion],
  ]
    .filter(Boolean)
    .join(" · ");

  const archivo = await armarExcel({
    desde: f.desde,
    hasta: f.hasta,
    filtros,
    filas: comps.map((c) => ({
      ...c,
      estadoTexto: ESTADOS[c.estado],
      esFacturado: cuentaComoFacturado(c),
      esNotaCredito: cuentaComoNotaCredito(c),
    })),
  });

  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="comprobantes-${f.desde}_${f.hasta}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
