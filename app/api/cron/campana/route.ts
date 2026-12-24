import { randomUUID, timingSafeEqual } from "node:crypto";
import { Resend } from "resend";
import { CONTACTO } from "@/lib/contacto";
import { campana, renderCampana, slugsConPrecio, type Campana, type PreciosCampana } from "@/lib/email/campanas";
import { SIGNUP_CLOSE_MS } from "@/lib/launch";
import { SITE_URL } from "@/lib/site";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { revistaToken, unsubscribeToken } from "@/lib/tokens";
import { llegoPorRevista } from "@/lib/top100/suscripcion";

// Envío manual de una campaña a la lista de espera. Lo llama el workflow "Campaña a la lista de espera"
// (.github/workflows/campana.yml) con Authorization: Bearer CRON_SECRET. Tres modos:
// - conteo: dice a cuántas personas les llegaría y con qué precios, sin enviar nada.
// - prueba: manda un solo correo a hola@viviendovino.com, con "[Prueba]" en el asunto. No marca a nadie.
// - enviar: manda la campaña. Exige confirmar=<id de la campaña>. Es idempotente: cada persona se registra en
//   waitlist_email_sends antes de enviarse, así que repetirlo solo manda a quien faltó.

export const maxDuration = 300;

const BATCH_SIZE = 100;
const PAGE = 1000;
const BUZON = CONTACTO.correo.texto;

type Signup = { id: string; email: string; source: string | null; created_at: string };

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Precios de la tienda ahora mismo: el más bajo de los vinos activos y el de cada vino que cita la campaña. */
async function precios(c: Campana): Promise<PreciosCampana> {
  const { data, error } = await supabaseAdmin().from("productos").select("slug, precio_centavos").eq("activo", true);
  if (error) throw new Error(`precios: ${error.code} ${error.message}`);
  const filas = (data ?? []) as { slug: string; precio_centavos: number }[];
  const porSlug = Object.fromEntries(filas.map((f) => [f.slug, f.precio_centavos]));
  const faltan = slugsConPrecio(c).filter((s) => !porSlug[s]);
  if (faltan.length) throw new Error(`Vinos citados sin precio activo: ${faltan.join(", ")}`);
  return { desdeCentavos: Math.min(...filas.map((f) => f.precio_centavos)), porSlug };
}

async function pendientes(c: Campana): Promise<Signup[]> {
  const db = supabaseAdmin();
  const signups: Signup[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = db.from("waitlist_signups").select("id, email, source, created_at").is("unsubscribed_at", null).eq("consent", true);
    if (c.audience === "not_purchased") q = q.is("purchased_at", null);
    const { data, error } = await q.order("created_at").range(from, from + PAGE - 1);
    if (error) throw new Error(`signups: ${error.code} ${error.message}`);
    signups.push(...(data as Signup[]));
    if (data.length < PAGE) break;
  }
  const enviados = new Set<string>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from("waitlist_email_sends").select("signup_id").eq("step", c.id).range(from, from + PAGE - 1);
    if (error) throw new Error(`sends: ${error.code} ${error.message}`);
    for (const r of data) enviados.add(r.signup_id as string);
    if (data.length < PAGE) break;
  }
  // Los textos hablan de la lista de espera: quien llegó después por la revista Top 100 no los recibe.
  return signups.filter((s) => !enviados.has(s.id) && !llegoPorRevista(s, SIGNUP_CLOSE_MS));
}

const bajaUrl = (id: string) => `${SITE_URL}/api/waitlist/unsubscribe?token=${encodeURIComponent(unsubscribeToken(id))}`;
/** Descarga directa de la revista, personal y con vencimiento. */
const pdfUrl = (id: string) => `${SITE_URL}/api/top100/pdf?t=${encodeURIComponent(revistaToken(id))}`;

async function enviar(c: Campana, lista: Signup[], p: PreciosCampana) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.EMAIL_FROM!;
  const db = supabaseAdmin();
  let sent = 0;
  let failed = 0;
  const errores: string[] = [];
  for (let i = 0; i < lista.length; i += BATCH_SIZE) {
    const chunk = lista.slice(i, i + BATCH_SIZE);
    const claimed = await db
      .from("waitlist_email_sends")
      .upsert(chunk.map((s) => ({ signup_id: s.id, step: c.id })), { onConflict: "signup_id,step", ignoreDuplicates: true })
      .select("signup_id");
    if (claimed.error) throw new Error(`claim: ${claimed.error.code} ${claimed.error.message}`);
    const ids = new Set((claimed.data ?? []).map((r) => r.signup_id as string));
    const lote = chunk.filter((s) => ids.has(s.id));
    if (lote.length === 0) continue;

    const { error } = await resend.batch.send(
      lote.map((s) => {
        const url = bajaUrl(s.id);
        const { subject, html, text } = renderCampana(c, url, p, pdfUrl(s.id));
        return {
          from,
          to: s.email,
          replyTo: BUZON,
          subject,
          html,
          text,
          headers: { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        };
      }),
    );
    if (error) {
      failed += lote.length;
      errores.push(`${error.name}: ${error.message}`);
      console.error("campana: falló un lote", c.id, `${error.name}: ${error.message}`);
      // Liberamos la reserva para que un nuevo envío lo reintente.
      await db.from("waitlist_email_sends").delete().eq("step", c.id).in("signup_id", lote.map((s) => s.id));
      // Si el servicio de correo pone un límite (por ejemplo, el diario del plan), no seguimos insistiendo.
      if (/limit|quota|rate/i.test(`${error.name} ${error.message}`)) break;
    } else {
      sent += lote.length;
    }
    if (i + BATCH_SIZE < lista.length) await new Promise((r) => setTimeout(r, 600));
  }
  return { sent, failed, errores: errores.slice(0, 3) };
}

async function handle(request: Request) {
  if (!authorized(request)) return Response.json({ ok: false, error: "No autorizado" }, { status: 401 });
  const url = new URL(request.url);
  const c = campana(url.searchParams.get("campana") ?? "");
  const modo = url.searchParams.get("modo") ?? "conteo";
  if (!c) return Response.json({ ok: false, error: "Campaña desconocida" }, { status: 400 });
  if (!["conteo", "prueba", "enviar"].includes(modo)) return Response.json({ ok: false, error: "Modo desconocido" }, { status: 400 });
  if ((modo === "prueba" || modo === "enviar") && (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)) {
    return Response.json({ ok: false, error: "Faltan RESEND_API_KEY o EMAIL_FROM" }, { status: 500 });
  }

  try {
    const p = await precios(c);
    const resumen = {
      campana: c.id,
      nombre: c.name,
      asunto: c.subject,
      desde: `$${Math.round(p.desdeCentavos / 100)}`,
      citados: Object.fromEntries(slugsConPrecio(c).map((s) => [s, `$${Math.round(p.porSlug[s] / 100)}`])),
    };

    if (modo === "prueba") {
      const { subject, html, text } = renderCampana(c, `${SITE_URL}/api/waitlist/unsubscribe?token=prueba`, p, pdfUrl(randomUUID()));
      const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: process.env.EMAIL_FROM!,
        to: BUZON,
        replyTo: BUZON,
        subject: `[Prueba] ${subject}`,
        html,
        text,
      });
      if (error) return Response.json({ ok: false, modo, ...resumen, error: `${error.name}: ${error.message}` }, { status: 502 });
      return Response.json({ ok: true, modo, ...resumen, enviadoA: BUZON });
    }

    const lista = await pendientes(c);
    if (modo === "conteo") return Response.json({ ok: true, modo, ...resumen, pendientes: lista.length });

    if (url.searchParams.get("confirmar") !== c.id) {
      return Response.json({ ok: false, error: `Para enviar hay que confirmar con confirmar=${c.id}` }, { status: 400 });
    }
    const r = await enviar(c, lista, p);
    console.log("campana:", JSON.stringify({ campana: c.id, pendientes: lista.length, ...r }));
    return Response.json({ ok: r.failed === 0, modo, ...resumen, pendientes: lista.length, ...r });
  } catch (err) {
    const mensaje = err instanceof Error ? err.message : String(err);
    console.error("campana: error", mensaje);
    return Response.json({ ok: false, error: mensaje }, { status: 500 });
  }
}

export const POST = handle;
