// Lugar de espera para las páginas con slug que cargan dentro de <Suspense> (ficha de vino, blog, servicios).
// Sin él, al navegar Next.js no encuentra arriba ningún elemento de la página nueva al cual desplazarse y deja la
// posición de la página anterior: se aterrizaba al final de la ficha (16 dic 2026). Ocupa la pantalla mientras carga.
export function PaginaCargando() {
  return <div aria-busy="true" style={{ minHeight: "100svh" }} />;
}
