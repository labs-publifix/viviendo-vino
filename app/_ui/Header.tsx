"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart/store";
import { SERVICIOS_ENLACES } from "@/lib/servicios/enlaces";
import { ButtonLink } from "./Button";
import { SocialLinks } from "./SocialLinks";
import { Icon } from "./Icon";
import { Buscador } from "./buscar/Buscador";
import styles from "./Header.module.css";

// Encabezado (reestructura del 16 dic 2026), ordenado por objetivo: Vinos (comprar), Descubrir (ayuda para elegir)
// y Nosotros (confianza, con Servicios dentro). A la derecha, "Escanea tu vino" (Wine Scan, acceso directo) y el
// carrito, con la lupa del buscador (16 dic 2026) antes. En pantallas angostas, Wine Scan queda como cámara junto al carrito y los menús se vuelven secciones
// expandibles. "Envíos" vive en el pie (9 dic 2026).
type Item = { href: string; label: string; destacado?: boolean; grupo?: string };
const MENUS: { id: string; label: string; items: Item[] }[] = [
  {
    id: "vinos",
    label: "Vinos",
    items: [
      { href: "/vinos", label: "Todos los vinos", destacado: true },
      { href: "/vinos#tintos", label: "Tintos" },
      { href: "/vinos#blancos-rosado", label: "Blancos y rosados" },
      { href: "/vinos#espumosos", label: "Espumosos" },
      { href: "/vinos#selecciones", label: "Selecciones" },
      { href: "/vinos#kits", label: "Kits con envío gratis" },
    ],
  },
  {
    id: "descubrir",
    label: "Descubrir",
    items: [
      { href: "/wine-scan", label: "Wine Scan" },
      { href: "/quiz", label: "Quiz IA" },
      { href: "/blog", label: "Blog" },
      { href: "/#como-funciona", label: "Cómo funciona" },
    ],
  },
  {
    id: "nosotros",
    label: "Nosotros",
    items: [
      { href: "/nosotros", label: "Nuestra historia" },
      ...SERVICIOS_ENLACES.map((s, i) => ({ href: s.href, label: s.texto, grupo: i === 0 ? "Servicios" : undefined })),
      { href: "/servicios", label: "Ver todos los servicios" },
    ],
  },
];

/** `cartCount` solo para la página de componentes; en la tienda se lee del carrito guardado. */
export function Header({ cartCount: forcedCount }: { cartCount?: number }) {
  const [open, setOpen] = useState(false);
  // Menú desplegable abierto (uno a la vez): "vinos", "descubrir", "nosotros" o null.
  const [menu, setMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLLIElement | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const { botellas } = useCart();
  const cartCount = forcedCount ?? botellas;

  // Desplegable: se cierra con Escape (el foco vuelve al botón) o al hacer clic fuera.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(null);
      menuBtnRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [menu]);

  const closeAll = () => {
    setOpen(false);
    setMenu(null);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.logo} aria-label="Viviendo Vino, inicio">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG maestro del logotipo */}
          <img src="/brand/logo-color.svg" alt="" width={786} height={250} />
        </Link>

        <nav className={`${styles.nav} ${open ? styles.open : ""}`} id="menu-principal" aria-label="Principal">
          <ul>
            {MENUS.map((m) => {
              const abierto = menu === m.id;
              return (
                <li
                  key={m.id}
                  ref={abierto ? menuRef : undefined}
                  className={styles.discover}
                  onBlur={(e) => {
                    // Al salir con Tab del desplegable, se cierra.
                    if (abierto && !e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(null);
                  }}
                >
                  <button
                    ref={abierto ? menuBtnRef : undefined}
                    type="button"
                    className={`${styles.navLink} ${styles.discoverBtn}`}
                    aria-expanded={abierto}
                    aria-controls={`menu-${m.id}`}
                    onClick={() => setMenu((v) => (v === m.id ? null : m.id))}
                  >
                    {m.label} <Icon name="chevron" size={14} />
                  </button>
                  <ul id={`menu-${m.id}`} className={`${styles.dropdown} ${abierto ? styles.dropdownOpen : ""}`}>
                    {m.items.map((item) => (
                      <li key={item.href}>
                        {item.grupo && (
                          <span className={styles.dropdownGrupo} aria-hidden="true">
                            {item.grupo}
                          </span>
                        )}
                        <Link
                          href={item.href}
                          className={`${styles.dropdownLink} ${item.destacado ? styles.dropdownAll : ""}`}
                          aria-label={item.grupo ? `${item.grupo}: ${item.label}` : undefined}
                          onClick={closeAll}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
          {/* Solo en el menú desplegable del móvil. */}
          <div className={styles.navSocial}>
            <SocialLinks label="Síguenos" />
          </div>
        </nav>

        <div className={styles.actions}>
          <Buscador onOpen={closeAll} />
          <ButtonLink href="/wine-scan" variant="secondary" className={styles.scan} onClick={closeAll}>
            <Icon name="camera" size={18} /> Escanea tu vino
          </ButtonLink>
          <Link href="/wine-scan" className={styles.scanIcon} aria-label="Escanea tu vino con Wine Scan" onClick={closeAll}>
            <Icon name="camera" size={22} />
          </Link>
          <Link href="/carrito" className={styles.cart} aria-label={`Carrito, ${cartCount} ${cartCount === 1 ? "botella" : "botellas"}`}>
            <Icon name="cart" size={22} />
            {cartCount > 0 && <span className={styles.count}>{cartCount}</span>}
          </Link>
          <button
            type="button"
            className={styles.menuBtn}
            aria-expanded={open}
            aria-controls="menu-principal"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? "close" : "menu"} size={22} />
          </button>
        </div>
      </div>
    </header>
  );
}
