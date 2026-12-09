import { CONTACTO } from "@/lib/contacto";
import styles from "./AyudaPedido.module.css";

// Línea discreta de ayuda en carrito y checkout (lee de lib/contacto.ts). No cambia nada del flujo.
export function AyudaPedido() {
  const { telefono, horario } = CONTACTO;
  return (
    <p className={styles.ayuda}>
      ¿Dudas con tu pedido? Llámanos o escríbenos por WhatsApp al {telefono.texto}. {horario}.
    </p>
  );
}
