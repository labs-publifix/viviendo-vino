import type { Pais } from "@/lib/top100/datos";
import styles from "./top100.module.css";

// Banderas circulares, simplificadas y decorativas: el nombre del país siempre va escrito al lado.
const franjas = (v: boolean, c: [string, number][]) => {
  const antes = c.map((_, i) => c.slice(0, i).reduce((n, [, w]) => n + w, 0));
  return c.map(([fill, w], i) => (v ? <rect key={i} x={antes[i]} width={w} height="24" fill={fill} /> : <rect key={i} y={antes[i]} height={w} width="24" fill={fill} />));
};
const DIBUJO: Record<Pais, React.ReactNode> = {
  España: franjas(false, [["#c8102e", 6], ["#f6c445", 12], ["#c8102e", 6]]),
  Italia: franjas(true, [["#1f8a4c", 8], ["#fff", 8], ["#cd212a", 8]]),
  Francia: franjas(true, [["#1f3f94", 8], ["#fff", 8], ["#e1323f", 8]]),
  Alemania: franjas(false, [["#111", 8], ["#d00", 8], ["#ffce00", 8]]),
  Argentina: (
    <>
      {franjas(false, [["#74acdf", 8], ["#fff", 8], ["#74acdf", 8]])}
      <circle cx="12" cy="12" r="2.4" fill="#f6b40e" />
    </>
  ),
  México: (
    <>
      {franjas(true, [["#006847", 8], ["#fff", 8], ["#ce1126", 8]])}
      <circle cx="12" cy="12" r="2.2" fill="#8a6a3b" />
    </>
  ),
  "Estados Unidos": (
    <>
      <rect width="24" height="24" fill="#fff" />
      {[0, 6.8, 13.6, 20.4].map((y) => (
        <rect key={y} y={y} width="24" height="3.4" fill="#b22234" />
      ))}
      <rect width="12" height="13.6" fill="#3c3b6e" />
    </>
  ),
  Australia: (
    <>
      <rect width="24" height="24" fill="#012169" />
      <path d="M0 0l12 12M12 0L0 12" stroke="#fff" strokeWidth="2.4" />
      <path d="M6 0v12M0 6h12" stroke="#e4002b" strokeWidth="2" />
      <circle cx="17.5" cy="8" r="1.3" fill="#fff" />
      <circle cx="17.5" cy="17" r="1.3" fill="#fff" />
      <circle cx="7" cy="18" r="1.8" fill="#fff" />
    </>
  ),
};

export function Bandera({ pais }: { pais: Pais }) {
  return (
    <svg className={styles.bandera} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      {DIBUJO[pais]}
    </svg>
  );
}
