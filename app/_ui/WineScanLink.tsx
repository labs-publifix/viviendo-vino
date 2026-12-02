import Link from "next/link";
import { Icon } from "./Icon";
import styles from "./WineScanLink.module.css";

// Acceso a Wine Scan dentro de una página (portada, armador, catálogo, resultado del Quiz): un enlace de texto con
// cámara, no un botón, para no competir con la acción principal de cada página.

export function WineScanLink({ children, tone = "light", className }: { children: React.ReactNode; tone?: "light" | "dark"; className?: string }) {
  return (
    <Link href="/wine-scan" className={`${styles.link} ${styles[tone]} ${className ?? ""}`}>
      <Icon name="camera" size={18} />
      <span>{children}</span>
      <Icon name="arrow" size={16} />
    </Link>
  );
}
