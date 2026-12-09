// Foto del Quiz IA (pareja eligiendo respuestas en el celular, 9 dic 2026). Se usa en la entrada de /quiz y en el
// teaser 06 de la portada. AVIF con respaldo WebP; 4:3, 2000 × 1497 en el original.

const ANCHOS = [640, 960, 1280, 1600];
const set = (ext: string) => ANCHOS.map((w) => `/img/quiz/pareja-${w}.${ext} ${w}w`).join(", ");

export function QuizFoto({ sizes, className, prioridad = false }: { sizes: string; className?: string; prioridad?: boolean }) {
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element -- foto ya optimizada en varios tamaños */}
      <img
        src="/img/quiz/pareja-1280.webp"
        srcSet={set("webp")}
        sizes={sizes}
        alt="Una pareja en casa, con una copa de vino, contestando el Quiz IA en el celular"
        width={1600}
        height={1198}
        className={className}
        loading={prioridad ? "eager" : "lazy"}
        fetchPriority={prioridad ? "high" : undefined}
        decoding="async"
      />
    </picture>
  );
}
