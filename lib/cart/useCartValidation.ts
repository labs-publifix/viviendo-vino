import { useEffect, useState } from "react";
import { leerApartado } from "./apartado";
import type { Linea } from "./lineas";
import type { CarritoBotellas } from "./validate";

// Pide al servidor que revise el carrito (precios de la base, envío de cada selección y existencias del momento) cada
// vez que cambia y cada vez que se abre: así, al volver a un carrito guardado, se confirma que las botellas siguen ahí.

export type CartValidation = { status: "idle" | "loading" | "done" | "error"; carrito: CarritoBotellas | null; error?: string };

/** El apartado de este navegador (si hay), para que sus botellas cuenten como suyas. */
function apartadoPrevio() {
  const a = leerApartado();
  return a ? { id: a.id, token: a.token } : undefined;
}

export function useCartValidation(lineas: readonly Linea[], enabled: boolean): CartValidation {
  const [validation, setValidation] = useState<CartValidation>({ status: "idle", carrito: null });
  const key = JSON.stringify(lineas);

  useEffect(() => {
    if (!enabled || lineas.length === 0) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refleja la petición al servidor en curso
    setValidation((v) => ({ ...v, status: "loading" }));
    fetch("/api/carrito/validar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lineas, previo: apartadoPrevio() }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data?.grupos)) throw new Error(data?.error ?? "No pudimos revisar tu carrito.");
        setValidation({ status: "done", carrito: data as CarritoBotellas });
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setValidation({ status: "error", carrito: null, error: e instanceof Error ? e.message : "No pudimos revisar tu carrito." });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` resume el contenido del carrito
  }, [enabled, key]);

  return validation;
}
