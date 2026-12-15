"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { cart } from "@/lib/cart/store";

type Kit = { slug: string; name: string; items: { slug: string; quantity: number }[] };

const SLUG = /^[a-z0-9-]{1,120}$/;

/** ?vinos=slug:2,otro:1 (Quiz IA) → botellas. Ignora lo que no tenga forma válida. */
function leerVinos(raw: string | null) {
  if (!raw) return [];
  return raw
    .split(",")
    .map((p) => p.split(":"))
    .filter(([slug, q]) => SLUG.test(slug ?? "") && /^[1-9][0-9]?$/.test(q ?? ""))
    .map(([slug, q]) => ({ slug, quantity: Number(q) }));
}

export function Redirigir({ kits }: { kits: Kit[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const hecho = useRef(false);

  useEffect(() => {
    if (hecho.current) return;
    hecho.current = true;
    const kit = kits.find((k) => k.slug === params.get("kit"));
    const vinos = leerVinos(params.get("vinos"));
    if (kit && params.get("agregar")) {
      cart.agregarVarias(kit.items, { nombre: `Kit ${kit.name}`, origen: kit.slug });
      router.replace("/carrito");
    } else if (vinos.length > 0) {
      cart.agregarVarias(vinos, { nombre: "Tu caja del quiz", origen: "quiz" });
      router.replace("/carrito");
    } else {
      router.replace(kit ? "/vinos#kits" : "/vinos");
    }
  }, [kits, params, router]);

  return (
    <p role="status" style={{ padding: "48px var(--gutter)", color: "var(--muted)" }}>
      Llevándote a la tienda…
    </p>
  );
}
