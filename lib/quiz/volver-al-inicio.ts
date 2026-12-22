// Tocar el logo (enlace a "/") o "Quiz" en el menú (enlace a "/quiz") debe empezar de cero, aunque el resultado viva en
// esa misma dirección. Next no vuelve a montar la página si ya estás en ella, y al regresar desde otra conserva su
// estado; por eso se escucha el toque del enlace. El botón "atrás" del navegador no pasa por aquí: ahí el resultado sigue.

let pedido: string | null = null; // enlace tocado desde otra página, por atender al llegar
let instalado = false;
const oyentes = new Map<string, () => void>();

function alTocar(e: MouseEvent) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target === "_blank" || a.origin !== window.location.origin || a.hash) return;
  pedido = a.pathname;
  const aqui = oyentes.get(a.pathname);
  if (aqui) {
    pedido = null;
    aqui();
  }
}

/** Llama a `reiniciar` cuando se toca un enlace a `ruta`, o al llegar si se tocó desde otra página. */
export function alVolverAlInicio(ruta: string, reiniciar: () => void): () => void {
  if (!instalado) {
    instalado = true;
    document.addEventListener("click", alTocar, true);
  }
  oyentes.set(ruta, reiniciar);
  if (pedido === ruta) reiniciar();
  pedido = null;
  return () => {
    if (oyentes.get(ruta) === reiniciar) oyentes.delete(ruta);
  };
}
