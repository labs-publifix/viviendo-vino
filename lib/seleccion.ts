/** "Selección La Selezione"; evita "Selección Selección del Norte" cuando el alias ya empieza con la palabra. */
export function etiquetaSeleccion(alias: string): string {
  const a = alias.trim();
  return /^selecci[oó]n\b/i.test(a) ? a : `Selección ${a}`;
}
