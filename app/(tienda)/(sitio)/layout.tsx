import { Suspense, type ReactNode } from "react";
import { AgeGate, AGE_GATE_SCRIPT } from "@/app/_ui/AgeGate";
import { Analytics } from "@/app/_ui/Analytics";
import { AnnouncementBar } from "@/app/_ui/AnnouncementBar";
import { CodigoCampana } from "@/app/_ui/CodigoCampana";
import { Footer } from "@/app/_ui/Footer";
import { Header } from "@/app/_ui/Header";
import { MedirCarrito } from "@/app/_ui/MedirCarrito";
import { AvisoCarrito } from "@/app/_ui/AvisoCarrito";
import { ReproductorRafa } from "@/app/_ui/voz/Voz";
import { getAnunciosTienda } from "@/lib/anuncios-repo";

// Marquesina editable desde /admin/anuncios (con respaldo si la base no responde).
async function Anuncios() {
  return <AnnouncementBar items={await getAnunciosTienda()} />;
}

// Marco de la tienda: anuncio, encabezado y pie. Siempre en claro (la tienda no sigue el modo oscuro).
export default function SitioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* Antes del aviso: si ya confirmó su edad, el aviso no llega a pintarse. */}
      <script dangerouslySetInnerHTML={{ __html: AGE_GATE_SCRIPT }} />
      <AgeGate />
      <CodigoCampana />
      <a href="#contenido" className="vv-skip">
        Saltar al contenido
      </a>
      <Anuncios />
      <Header />
      <main id="contenido">{children}</main>
      <Footer />
      <Analytics />
      {/* Leen la ruta: van en Suspense para que la ficha de un vino se pueda regenerar al guardarlo en el panel. */}
      <Suspense fallback={null}>
        <MedirCarrito />
        <AvisoCarrito />
      </Suspense>
      <ReproductorRafa />
    </>
  );
}
