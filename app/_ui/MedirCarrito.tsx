"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useCart } from "@/lib/cart/store";
import { registrarMomento } from "@/lib/cart/medicion";

// Métricas de carrito (Panel › Carritos): con al menos un kit, el carrito "se creó"; en /carrito "se vio"; en
// /checkout "llegó al checkout". No pinta nada.
export function MedirCarrito() {
  const { kits } = useCart();
  const ruta = usePathname();
  useEffect(() => {
    if (kits.length === 0) return;
    registrarMomento("creado", kits.length);
    if (ruta === "/carrito") registrarMomento("carrito", kits.length);
    if (ruta === "/checkout") registrarMomento("checkout", kits.length);
  }, [kits.length, ruta]);
  return null;
}
