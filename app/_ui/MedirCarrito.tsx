"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useCart } from "@/lib/cart/store";
import { registrarMomento } from "@/lib/cart/medicion";

// Métricas de carrito (Panel › Carritos): con al menos una botella, el carrito "se creó"; en /carrito "se vio"; en
// /checkout "llegó al checkout". No pinta nada. Se mide en botellas (venta por botella, 15 dic 2026).
export function MedirCarrito() {
  const { botellas } = useCart();
  const ruta = usePathname();
  useEffect(() => {
    if (botellas === 0) return;
    // La métrica guarda "kits" (0 a 10) hasta que el panel cuente botellas (F3): cajas de 6 redondeadas hacia arriba.
    const cajas = Math.ceil(botellas / 6);
    registrarMomento("creado", cajas);
    if (ruta === "/carrito") registrarMomento("carrito", cajas);
    if (ruta === "/checkout") registrarMomento("checkout", cajas);
  }, [botellas, ruta]);
  return null;
}
