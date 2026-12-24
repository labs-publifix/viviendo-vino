"use client";

import { useEffect } from "react";
import { EVENTO_AGREGADO, type DetalleAgregado } from "@/lib/cart/store";
import { evento } from "@/lib/analytics";

/** GA4: clics a fichas y botellas agregadas al carrito desde el artículo. */
export function Medir({ id }: { id: string }) {
  useEffect(() => {
    const raiz = document.getElementById(id);
    const clic = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='/vinos/']");
      if (a) evento("top100_clic_ficha", { vino: a.getAttribute("href")!.slice("/vinos/".length) });
    };
    const agregado = (e: Event) => {
      const d = (e as CustomEvent<DetalleAgregado>).detail;
      evento("top100_agregado_carrito", { vino: d.nombre, cantidad: d.cantidad });
    };
    raiz?.addEventListener("click", clic);
    window.addEventListener(EVENTO_AGREGADO, agregado);
    return () => {
      raiz?.removeEventListener("click", clic);
      window.removeEventListener(EVENTO_AGREGADO, agregado);
    };
  }, [id]);
  return null;
}
