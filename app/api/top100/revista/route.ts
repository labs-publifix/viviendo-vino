import { Resend } from "resend";
import { z } from "zod";
import { registrarCorreo } from "@/lib/email/registro";
import { renderRevistaEmail } from "@/lib/email/revista";
import { EMAIL_ERROR } from "@/lib/messages";
import { isRateLimited } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { RUTA_TOP100, SLUG_TOP100 } from "@/lib/top100/meta";
import { enlaceRevista, VENCE_CORREO_S, VENCE_PANTALLA_S } from "@/lib/top100/revista";
import { altaRevista, cambioRevista } from "@/lib/top100/suscripcion";
import { emailSchema } from "@/lib/waitlist-schema";

// Descarga de la revista "Los 100 de Rafa 2026" a cambio del correo. Guarda la solicitud (guide_requests: fecha y
// permiso), registra el correo en la lista de suscriptores (waitlist_signups, origen top100-rafa-2026) y entrega un
// enlace firmado que vence, en pantalla y por correo. No revela si el correo ya estaba.

const MIN_FILL_MS = 1500;
/** Envíos al mismo correo por hora, para que nadie llene un buzón ajeno. */
const MAX_POR_CORREO_HORA = 3;
/** Correos de la revista por hora en total. Pasado el tope, la descarga sigue en pantalla pero no se manda correo. */
const MAX_TOTAL_HORA = 300;
const ERROR = "Algo salió mal de nuestro lado. Intenta de nuevo en un momento.";

const schema = z.object({
  email: emailSchema,
  consent: z.literal(true),
  marketing: z.boolean().default(false),
  website: z.string().max(200).optional(),
  startedAt: z.number().int().optional(),
});

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isRateLimited(`revista:${ip}`)) return fail(429, "Demasiados intentos. Espera unos minutos y vuelve a probar.");

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const campo = parsed.error.issues[0]?.path[0];
    if (campo === "email") return fail(400, EMAIL_ERROR);
    if (campo === "consent") return fail(400, "Acepta el aviso de privacidad para descargar la revista.");
    return fail(400, "No pudimos leer tu solicitud. Recarga la página e intenta de nuevo.");
  }
  const { email, marketing, website, startedAt } = parsed.data;
  if (website) return Response.json({ ok: true }); // Bot: éxito sin guardar ni entregar nada.
  if (startedAt !== undefined && Date.now() - startedAt < MIN_FILL_MS) return fail(400, "Fue muy rápido. Vuelve a tocar el botón.");

  // Primero el enlace: si la revista no está disponible, no se piden datos a cambio de nada.
  const [url, urlCorreo] = await Promise.all([enlaceRevista(VENCE_PANTALLA_S), enlaceRevista(VENCE_CORREO_S)]);
  if (!url || !urlCorreo) return fail(503, "La revista no está disponible en este momento. Intenta de nuevo más tarde.");

  const db = supabaseAdmin();
  const ahora = new Date().toISOString();
  const desde = new Date(Date.now() - 3600 * 1000).toISOString();
  const cuenta = () => db.from("guide_requests").select("id", { count: "exact", head: true }).gte("created_at", desde);
  const [suyos, total] = await Promise.all([cuenta().eq("email", email), cuenta().eq("guide_slug", SLUG_TOP100)]);
  if (suyos.error || total.error) {
    console.error("revista: no se revisó el historial", (suyos.error ?? total.error)?.code);
    return fail(500, ERROR);
  }
  if ((suyos.count ?? 0) >= MAX_POR_CORREO_HORA) return Response.json({ ok: true, url, correo: false });

  const solicitud = await db.from("guide_requests").insert({ email, guide_slug: SLUG_TOP100, marketing_consent: marketing }).select("id").single();
  if (solicitud.error) {
    console.error("revista: no se guardó la solicitud", solicitud.error.code);
    return fail(500, ERROR);
  }
  const id = solicitud.data.id as string;

  let lista = await db.from("waitlist_signups").insert(altaRevista(email, marketing, ahora));
  if (lista.error?.code === "23505") lista = await db.from("waitlist_signups").update(cambioRevista(marketing, ahora)).eq("email", email);
  if (lista.error) {
    console.error("revista: no se guardó en la lista", id, lista.error.code);
    return fail(500, ERROR);
  }

  // Si el correo falla, la persona ya tiene su enlace en pantalla: no se le muestra error.
  let enviado = false;
  if ((total.count ?? 0) < MAX_TOTAL_HORA) {
    try {
      const apiKey = process.env.RESEND_API_KEY;
      const from = process.env.EMAIL_FROM;
      if (!apiKey || !from) throw new Error("Faltan RESEND_API_KEY o EMAIL_FROM");
      const origin = process.env.VERCEL_ENV === "production" ? SITE_URL : new URL(request.url).origin;
      const { subject, html, text } = renderRevistaEmail({ pdfUrl: urlCorreo, articuloUrl: `${origin}${RUTA_TOP100}` });
      const { data, error } = await new Resend(apiKey).emails.send({ from, to: email, subject, html, text });
      await registrarCorreo({ tipo: "guia", para: "cliente", destinatario: email, asunto: subject, referencia: SLUG_TOP100, resultado: error ? { error: error.name } : { id: data?.id ?? null } });
      if (error) throw new Error(error.name);
      enviado = true;
      await db.from("guide_requests").update({ sent_at: new Date().toISOString() }).eq("id", id);
    } catch (e) {
      console.error("revista: falló el envío", id, e instanceof Error ? e.message : "error");
    }
  }
  return Response.json({ ok: true, url, correo: enviado });
}
