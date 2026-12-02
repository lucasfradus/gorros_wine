"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../admin.module.css";

interface Item {
  href: string;
  label: string;
  section?: string;
  /** Para las pantallas de la sección que no cuelgan de `href`. */
  match?: (pathname: string) => boolean;
}

// El detalle de un cobro vive en /admin/facturacion/<uuid> por herencia: es de
// Mercado Pago, no de Facturación, aunque la URL diga otra cosa.
const DETALLE_COBRO = /^\/admin\/facturacion\/[0-9a-f-]{36}$/i;

function coincide(item: Item, pathname: string): boolean {
  if (item.match?.(pathname)) return true;
  if (item.href === "/admin") return pathname === "/admin";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Cliente sólo por `usePathname`, que es lo único que necesita el navegador
 * acá: marcar cuál es la sección abierta.
 */
export function NavLinks({
  showUsers,
  showFacturacion,
}: {
  showUsers: boolean;
  showFacturacion: boolean;
}) {
  const pathname = usePathname();

  // En orden de pantalla, y cada ítem con su sección: con ítems que dependen
  // del rol, el título no puede ir pegado al primero, porque ése puede no
  // estar. Catálogo lo ven los dos roles: `ROLE_DESCRIPTION` dice que el
  // editor maneja "catálogo, precios y eventos".
  const items: Item[] = [
    { href: "/admin", label: "Inicio" },
    { href: "/admin/clientes", label: "Clientes", section: "Negocio" },
    ...(showFacturacion
      ? [
          { href: "/admin/facturacion", label: "Facturación", section: "Negocio" },
          {
            href: "/admin/facturacion/cobros",
            label: "Mercado Pago",
            section: "Cobros",
            match: (p: string) => DETALLE_COBRO.test(p),
          },
          {
            href: "/admin/facturacion/documentos",
            label: "Presupuestos y recibos",
            section: "Cobros",
          },
        ]
      : []),
    { href: "/admin/productos", label: "Productos", section: "Catálogo" },
    { href: "/admin/categorias", label: "Categorías", section: "Catálogo" },
    { href: "/admin/bodegas", label: "Bodegas", section: "Catálogo" },
    { href: "/admin/varietales", label: "Varietales", section: "Catálogo" },
    { href: "/admin/contenido", label: "Contenido", section: "Sitio" },
    { href: "/admin/eventos", label: "Eventos", section: "Sitio" },
    ...(showFacturacion
      ? [
          {
            href: "/admin/facturacion/cuenta-mp",
            label: "Cuenta de Mercado Pago",
            section: "Configuración",
          },
        ]
      : []),
    ...(showUsers
      ? [{ href: "/admin/usuarios", label: "Usuarios", section: "Configuración" }]
      : []),
    { href: "/admin/cuenta", label: "Mi cuenta", section: "Cuenta" },
  ];

  // Gana el más específico: en /admin/facturacion/cobros coinciden Facturación
  // y Mercado Pago, y la sección abierta es la segunda.
  const activo = items
    .filter((item) => coincide(item, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav className={styles.nav}>
      {items.map((item, i) => {
        const active = item.href === activo;
        const abreSeccion = item.section && item.section !== items[i - 1]?.section;

        return (
          // Fragment y no <div>: así el enlace queda como hijo directo del
          // flex del nav y el layout no se rompe.
          <Fragment key={item.href}>
            {abreSeccion ? <span className={styles.navSection}>{item.section}</span> : null}
            <Link
              href={item.href}
              className={`${styles.navLink} ${active ? styles.navLinkActive : ""}`}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
            </Link>
          </Fragment>
        );
      })}
    </nav>
  );
}
