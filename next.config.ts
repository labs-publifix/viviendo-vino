import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // CSS incrustado en el <head> en lugar de <link>: PageSpeed marcaba ~590 ms de CSS que bloquea el primer pintado
  // en móvil. Costo: el CSS ya no se guarda aparte en caché entre páginas. Si no mejora la medición, quitar.
  // Server Actions: hasta 4 MB por envío para los audios de la voz de Rafa (máximo 3 MB por archivo, más el formulario).
  experimental: { inlineCss: true, serverActions: { bodySizeLimit: "4mb" } },
  // El blog lee content/blog/*.md y las imágenes para compartir usan Inter y el avatar: se incluyen en el
  // despliegue para cuando una página se regenera en el servidor (las que muestran el catálogo).
  outputFileTracingIncludes: {
    "/": ["./content/blog/**/*"],
    "/inicio": ["./content/blog/**/*"],
    "/blog": ["./content/blog/**/*"],
    "/blog/*": ["./content/blog/**/*"],
    // El panel lee el backlog editorial y los archivos del blog.
    "/admin/contenido/blog": ["./content/blog/**/*"],
    // Wine Scan lee su base de conocimiento (prompt de sistema y perfiles del catálogo) en cada instancia.
    "/api/wine-scan": ["./wine-scan/knowledge/**/*"],
    // El Quiz IA lee la guía de voz de Wine Scan para su prompt de sistema.
    "/api/quiz/interpretar": ["./wine-scan/knowledge/voice.md"],
    "/api/quiz/texto": ["./wine-scan/knowledge/voice.md"],
    // Imágenes del perfil del quiz (tarjeta para historias y vista previa de enlaces): fuentes y logo.
    "/quiz/tarjeta/*": ["./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff", "./node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff", "./public/brand/logo-fondo-oscuro.svg"],
    "/quiz/og/*": ["./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff", "./node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff", "./public/brand/logo-fondo-oscuro.svg"],
    "/blog/*/opengraph-image*": ["./content/blog/**/*", "./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff", "./public/img/rafa-avatar.png"],
  },
  // Venta por botella (15 dic 2026): el armador de kits se quitó. Sus direcciones van al catálogo y a cada ficha; las
  // que agregaban botellas (?kit=…&agregar=1, ?vinos=) las atiende la página /arma-tu-kit.
  async redirects() {
    return [
      { source: "/arma-tu-kit", has: [{ type: "query", key: "vino", value: "(?<vino>[a-z0-9-]{1,120})" }], destination: "/vinos/:vino", permanent: true },
      {
        source: "/arma-tu-kit",
        missing: [
          { type: "query", key: "vinos" },
          { type: "query", key: "agregar" },
        ],
        destination: "/vinos",
        permanent: true,
      },
    ];
  },
  // El preview (dev.viviendovino.com y despliegues de Preview) nunca se indexa,
  // incluidos los archivos estáticos que no pasan por proxy.ts.
  async headers() {
    if (process.env.NEXT_PUBLIC_PREVIEW !== "true") return [];
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }];
  },
};

export default nextConfig;
