// Foto del Quiz IA (pareja eligiendo respuestas en el celular; versión final del 9 dic 2026). Se usa en la entrada de /quiz y en el
// teaser 06 de la portada. AVIF con respaldo WebP; 4:3, 1448 × 1086 en el original, con el acabado ilustrado de las fotos del sitio.

const ANCHOS = [640, 960, 1280, 1448];
const set = (ext: string) => ANCHOS.map((w) => `/img/quiz/final-${w}.${ext} ${w}w`).join(", ");

export function QuizFoto({ sizes, className, prioridad = false }: { sizes: string; className?: string; prioridad?: boolean }) {
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element -- foto ya optimizada en varios tamaños */}
      <img
        src="/img/quiz/final-1280.webp"
        srcSet={set("webp")}
        sizes={sizes}
        alt="Una pareja en casa, con una copa de vino, contestando el Quiz IA en el celular"
        width={1448}
        height={1086}
        className={className}
        loading={prioridad ? "eager" : "lazy"}
        fetchPriority={prioridad ? "high" : undefined}
        decoding="async"
      />
    </picture>
  );
}
