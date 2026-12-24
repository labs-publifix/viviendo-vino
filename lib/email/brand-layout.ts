import "server-only";
import { SITE_URL } from "@/lib/site";

// Plantilla de marca para todos los correos (lista de espera y guías del blog) (tablas + estilos en línea,
// compatible con Gmail, Outlook y Apple Mail). Ajustada al Manual de identidad:
// hueso, negro tinto y vino; titulares en Arial/Helvetica Bold; botón píldora.

const FONT = "Helvetica,Arial,sans-serif";
export const LOGO_PATH = "/email/logo-viviendo-vino.png";
export const LOGO_URL = `${SITE_URL}${LOGO_PATH}`;

export type BrandEmail = {
  /** <title> del HTML y asunto sugerido. */
  title: string;
  /** Texto de vista previa en la bandeja de entrada. */
  preheader: string;
  eyebrow: string;
  heading: string;
  /** Bloque entre líneas: etiqueta pequeña, dato grande en vino y notas. */
  highlight?: { label: string; value: string; sub?: string; note?: string };
  /** Pone el dato destacado después del cuerpo (por ejemplo, un código de descuento) y no bajo el titular. */
  highlightDespues?: boolean;
  /** Párrafos del cuerpo, en texto plano (se escapan). */
  paragraphs: string[];
  /** Botón principal. Opcional: un aviso puede no tener acción (p. ej. "va en camino"). */
  cta?: { label: string; url: string };
  /** Pone el botón justo después de los párrafos, antes de vinos y extras. */
  ctaArriba?: boolean;
  /** Segundo botón, de contorno, debajo del principal (solo con ctaArriba). */
  ctaContorno?: { label: string; url: string };
  /** Lista corta después de los párrafos (por ejemplo, las botellas de una caja). */
  items?: string[];
  /** Listas por grupo (por ejemplo, un envío por selección): título, una línea de detalle y sus renglones. */
  groups?: { title: string; meta?: string; items: string[] }[];
  /** Renglones de importes (subtotal, envío, total); el último va en negritas. */
  totals?: { label: string; value: string }[];
  /** Párrafos después de los grupos y los importes (dirección, factura, dudas). */
  closing?: string[];
  /** Firma al final del cuerpo, en cursiva (por ejemplo, "Salud, Rafa Aguirre"). */
  signature?: string;
  /** Enlace de texto bajo el botón, para una segunda acción. */
  secondary?: { label: string; url: string };
  /** Enlace de baja; los correos que no son de la lista (p. ej. una guía pedida) no lo llevan. */
  unsubscribeUrl?: string;
  /** Por qué recibe el correo. Por omisión, el texto de la lista de espera. */
  reason?: string;
  /** Foto principal, bajo el logo (ruta absoluta en el sitio; JPG o PNG, nunca WebP: Outlook no lo muestra). */
  hero?: { src: string; alt: string; width: number; height: number };
  /** Tarjetas de vinos, de dos en dos, después del cuerpo. */
  vinos?: { titulo: string; nombre: string; meta: string; precio: string; img: string; url: string }[];
  /** Título de la sección de vinos. */
  vinosTitulo?: string;
  /** Pasos numerados, después de los vinos. */
  pasos?: { titulo: string; texto: string }[];
  pasosTitulo?: string;
  /** Otras partes de la tienda (Wine Scan, quiz, blog). La primera va destacada en vino. */
  extras?: { etiqueta: string; titulo: string; texto: string; label: string; url: string }[];
  extrasTitulo?: string;
};

const WAITLIST_REASON = "Recibes este correo porque te registraste en la lista de espera en viviendovino.com.";

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function highlightHtml(h: NonNullable<BrandEmail["highlight"]>): string {
  return `
        <!-- Dato destacado -->
        <tr>
          <td class="px" style="padding:32px 40px 0 40px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #d7d0c9;border-bottom:1px solid #d7d0c9;">
              <tr>
                <td align="center" style="padding:24px 12px;">
                  <p style="margin:0 0 8px 0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#5c5454;">${escapeHtml(h.label)}</p>
                  <p class="date" style="margin:0;font-family:${FONT};font-size:24px;line-height:30px;font-weight:700;letter-spacing:-0.3px;color:#9a2030;">${escapeHtml(h.value)}</p>${
                    h.sub
                      ? `
                  <p style="margin:6px 0 0 0;font-family:${FONT};font-size:14px;line-height:20px;font-weight:400;color:#5c5454;">${escapeHtml(h.sub)}</p>`
                      : ""
                  }${
                    h.note
                      ? `
                  <p style="margin:16px 0 0 0;font-family:${FONT};font-size:14px;line-height:21px;font-weight:700;color:#0a0206;">${escapeHtml(h.note)}</p>`
                      : ""
                  }
                </td>
              </tr>
            </table>
          </td>
        </tr>
`;
}

function heroHtml(h: NonNullable<BrandEmail["hero"]>): string {
  return `
        <!-- Foto principal -->
        <tr>
          <td align="center" class="px" style="padding:36px 40px 0 40px;">
            <img src="${SITE_URL}${h.src}" width="520" alt="${escapeHtml(h.alt)}" style="width:100%;max-width:520px;height:auto;border-radius:16px;">
          </td>
        </tr>
`;
}

function seccionTitulo(t: string): string {
  return `<p style="margin:0 0 16px 0;font-family:${FONT};font-size:12px;line-height:18px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#5c5454;text-align:center;">${escapeHtml(t)}</p>`;
}

function vinoCelda(v: NonNullable<BrandEmail["vinos"]>[number]): string {
  return `<td class="vino" width="50%" valign="top" style="width:50%;padding:0 6px 12px 6px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#faf6f1;border:1px solid #d7d0c9;border-radius:14px;">
                  <tr><td align="center" style="padding:14px 14px 0 14px;"><a href="${v.url}"><img src="${SITE_URL}${v.img}" width="200" alt="${escapeHtml(v.nombre)}" style="width:100%;max-width:200px;height:auto;border-radius:10px;"></a></td></tr>
                  <tr><td style="padding:12px 16px 16px 16px;font-family:${FONT};">
                    <p style="margin:0 0 4px 0;font-size:11px;line-height:16px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#9a2030;">${escapeHtml(v.titulo)}</p>
                    <p style="margin:0 0 4px 0;font-size:15px;line-height:20px;font-weight:700;color:#0a0206;">${escapeHtml(v.nombre)}</p>
                    <p style="margin:0 0 10px 0;font-size:13px;line-height:18px;color:#5c5454;">${escapeHtml(v.meta)}</p>
                    <p style="margin:0;font-size:15px;line-height:20px;font-weight:700;color:#0a0206;">${escapeHtml(v.precio)} &nbsp;<a href="${v.url}" style="font-size:13px;font-weight:700;color:#9a2030;text-decoration:underline;">Ver y escuchar a Rafa</a></p>
                  </td></tr>
                </table>
              </td>`;
}

function vinosHtml(vinos: NonNullable<BrandEmail["vinos"]>, titulo?: string): string {
  const filas: string[] = [];
  for (let i = 0; i < vinos.length; i += 2) {
    filas.push(`<tr>
              ${vinoCelda(vinos[i])}
              ${vinos[i + 1] ? vinoCelda(vinos[i + 1]) : `<td class="vino" width="50%" style="width:50%;"></td>`}
            </tr>`);
  }
  return `
        <!-- Vinos -->
        <tr>
          <td class="px" style="padding:36px 34px 0 34px;">
            ${titulo ? seccionTitulo(titulo) : ""}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${filas.join("\n            ")}
            </table>
          </td>
        </tr>
`;
}

function pasosHtml(pasos: NonNullable<BrandEmail["pasos"]>, titulo?: string): string {
  return `
        <!-- Pasos -->
        <tr>
          <td class="px" style="padding:28px 40px 0 40px;">
            ${titulo ? seccionTitulo(titulo) : ""}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #d7d0c9;">
              ${pasos
                .map(
                  (p, i) => `<tr>
                <td width="44" valign="top" style="width:44px;padding:16px 0;font-family:${FONT};font-size:22px;line-height:24px;font-weight:700;color:#9a2030;">${String(i + 1).padStart(2, "0")}</td>
                <td valign="top" style="padding:16px 0;border-bottom:1px solid #d7d0c9;font-family:${FONT};">
                  <p style="margin:0 0 4px 0;font-size:16px;line-height:22px;font-weight:700;color:#0a0206;">${escapeHtml(p.titulo)}</p>
                  <p style="margin:0;font-size:15px;line-height:22px;color:#0a0206;">${escapeHtml(p.texto)}</p>
                </td>
              </tr>`,
                )
                .join("\n              ")}
            </table>
          </td>
        </tr>
`;
}

function extrasHtml(extras: NonNullable<BrandEmail["extras"]>, titulo?: string): string {
  const tarjeta = (e: NonNullable<BrandEmail["extras"]>[number], destacada: boolean) => {
    const fondo = destacada ? "#9a2030" : "#faf6f1";
    const texto = destacada ? "#f3ece4" : "#0a0206";
    const suave = destacada ? "#f3d9dc" : "#5c5454";
    const borde = destacada ? "#9a2030" : "#d7d0c9";
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;background-color:${fondo};border:1px solid ${borde};border-radius:14px;">
              <tr><td style="padding:${destacada ? "22px 22px" : "16px 18px"};font-family:${FONT};">
                <p style="margin:0 0 6px 0;font-size:11px;line-height:16px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${suave};">${escapeHtml(e.etiqueta)}</p>
                <p style="margin:0 0 6px 0;font-size:${destacada ? "20px" : "16px"};line-height:${destacada ? "26px" : "22px"};font-weight:700;color:${texto};">${escapeHtml(e.titulo)}</p>
                <p style="margin:0 0 12px 0;font-size:15px;line-height:22px;color:${texto};">${escapeHtml(e.texto)}</p>
                <a href="${e.url}" style="font-size:14px;line-height:20px;font-weight:700;color:${texto};text-decoration:underline;">${escapeHtml(e.label)} →</a>
              </td></tr>
            </table>`;
  };
  return `
        <!-- Descubre más -->
        <tr>
          <td class="px" style="padding:32px 40px 0 40px;">
            ${titulo ? seccionTitulo(titulo) : ""}
            ${extras.map((e, i) => tarjeta(e, i === 0)).join("\n            ")}
          </td>
        </tr>
`;
}

function botonHtml(cta: NonNullable<BrandEmail["cta"]>): string {
  return `
        <!-- Botón -->
        <tr>
          <td align="center" class="px" style="padding:36px 40px 0 40px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" bgcolor="#9a2030" style="background-color:#9a2030;border-radius:999px;">
                  <a href="${cta.url}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:#f3ece4;text-decoration:none;border-radius:999px;">${escapeHtml(cta.label)}</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
`;
}

function botonContornoHtml(cta: NonNullable<BrandEmail["ctaContorno"]>): string {
  return `
        <tr>
          <td align="center" class="px" style="padding:14px 40px 0 40px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="border:2px solid #9a2030;border-radius:999px;">
                  <a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:12px 28px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:#9a2030;text-decoration:none;border-radius:999px;">${escapeHtml(cta.label)}</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
`;
}

export function renderBrandEmail(email: BrandEmail): { html: string; text: string } {
  const paragraphs = email.paragraphs
    .map((p, i) => `<p style="margin:${i === email.paragraphs.length - 1 ? "0" : "0 0 18px 0"};">${escapeHtml(p)}</p>`)
    .join("\n            ");

  const html = `<!doctype html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(email.title)}</title>
<!--[if mso]><style>td,p,h1,a{font-family:Arial,Helvetica,sans-serif!important}</style><![endif]-->
<style>
  body { margin: 0; padding: 0; }
  img { border: 0; outline: none; text-decoration: none; display: block; }
  a { color: #9a2030; }
  @media (max-width: 620px) {
    .container { width: 100% !important; }
    .px { padding-left: 24px !important; padding-right: 24px !important; }
    .h1 { font-size: 28px !important; line-height: 34px !important; }
    .date { font-size: 20px !important; }
    .vino { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#e5ded7;">

<!-- Preheader: texto de vista previa en la bandeja de entrada -->
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#e5ded7;font-size:1px;line-height:1px;">
  ${escapeHtml(email.preheader)}
  &#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;
</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#e5ded7;">
  <tr>
    <td align="center" style="padding:32px 12px;">

      <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background-color:#f3ece4;border:1px solid #d7d0c9;border-top:4px solid #9a2030;">

        <!-- Logo -->
        <tr>
          <td align="center" class="px" style="padding:44px 40px 0 40px;">
            <img src="${LOGO_URL}" width="240" alt="Viviendo Vino" style="width:240px;height:auto;margin:0 auto;">
          </td>
        </tr>

${email.hero ? heroHtml(email.hero) : ""}
        <!-- Línea de acento -->
        <tr>
          <td align="center" style="padding:40px 0 28px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr><td width="32" height="1" style="width:32px;height:1px;line-height:1px;font-size:1px;background-color:#9a2030;">&nbsp;</td></tr>
            </table>
          </td>
        </tr>

        <!-- Eyebrow + titular -->
        <tr>
          <td align="center" class="px" style="padding:0 40px;">
            <p style="margin:0 0 14px 0;font-family:${FONT};font-size:12px;line-height:18px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#0a0206;">${escapeHtml(email.eyebrow)}</p>
            <h1 class="h1" style="margin:0;font-family:${FONT};font-size:34px;line-height:40px;font-weight:700;letter-spacing:-0.5px;color:#0a0206;">${escapeHtml(email.heading)}</h1>
          </td>
        </tr>
${email.highlight && !email.highlightDespues ? highlightHtml(email.highlight) : ""}
        <!-- Cuerpo -->
        <tr>
          <td class="px" style="padding:32px 40px 0 40px;font-family:${FONT};font-size:16px;line-height:26px;font-weight:400;color:#0a0206;">
            ${paragraphs}
          </td>
        </tr>
${email.cta && email.ctaArriba ? botonHtml(email.cta) + (email.ctaContorno ? botonContornoHtml(email.ctaContorno) : "") : ""}
${
  email.items?.length
    ? `
        <!-- Lista -->
        <tr>
          <td class="px" style="padding:20px 40px 0 40px;font-family:${FONT};font-size:15px;line-height:24px;font-weight:400;color:#0a0206;">
            ${email.items.map((i) => `<p style="margin:0 0 6px 0;">·&nbsp; ${escapeHtml(i)}</p>`).join("\n            ")}
          </td>
        </tr>
`
    : ""
}
${
  email.groups?.length
    ? `
        <!-- Grupos -->
        <tr>
          <td class="px" style="padding:12px 40px 0 40px;font-family:${FONT};font-size:15px;line-height:24px;font-weight:400;color:#0a0206;">
            ${email.groups
              .map(
                (g) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;border:1px solid #d7d0c9;border-radius:12px;">
              <tr><td style="padding:16px 18px;">
                <p style="margin:0;font-family:${FONT};font-size:15px;line-height:22px;font-weight:700;color:#0a0206;">${escapeHtml(g.title)}</p>${
                  g.meta ? `
                <p style="margin:2px 0 10px 0;font-family:${FONT};font-size:13px;line-height:19px;color:#5c5454;">${escapeHtml(g.meta)}</p>` : `
                <p style="margin:0 0 8px 0;"></p>`
                }
                ${g.items.map((i) => `<p style="margin:0 0 4px 0;">·&nbsp; ${escapeHtml(i)}</p>`).join("\n                ")}
              </td></tr>
            </table>`,
              )
              .join("\n            ")}
          </td>
        </tr>
`
    : ""
}
${
  email.totals?.length
    ? `
        <!-- Importes -->
        <tr>
          <td class="px" style="padding:20px 40px 0 40px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${FONT};font-size:15px;line-height:24px;color:#0a0206;">
              ${email.totals
                .map((t, i, all) => {
                  const ultimo = i === all.length - 1;
                  const estilo = ultimo ? "font-weight:700;border-top:1px solid #d7d0c9;padding-top:8px;" : "color:#5c5454;";
                  return `<tr><td style="${estilo}">${escapeHtml(t.label)}</td><td align="right" style="${estilo}">${escapeHtml(t.value)}</td></tr>`;
                })
                .join("\n              ")}
            </table>
          </td>
        </tr>
`
    : ""
}
${email.highlight && email.highlightDespues ? highlightHtml(email.highlight) : ""}
${email.vinos?.length ? vinosHtml(email.vinos, email.vinosTitulo) : ""}
${email.pasos?.length ? pasosHtml(email.pasos, email.pasosTitulo) : ""}
${email.extras?.length ? extrasHtml(email.extras, email.extrasTitulo) : ""}
${
  email.closing?.length
    ? `
        <!-- Cierre -->
        <tr>
          <td class="px" style="padding:24px 40px 0 40px;font-family:${FONT};font-size:15px;line-height:24px;font-weight:400;color:#0a0206;">
            ${email.closing.map((t) => `<p style="margin:0 0 12px 0;">${escapeHtml(t)}</p>`).join("\n            ")}
          </td>
        </tr>
`
    : ""
}
${
  email.signature
    ? `
        <tr>
          <td class="px" style="padding:24px 40px 0 40px;font-family:${FONT};font-size:16px;line-height:24px;font-style:italic;color:#0a0206;">${escapeHtml(email.signature)}</td>
        </tr>
`
    : ""
}
${email.cta && !email.ctaArriba ? botonHtml(email.cta) : ""}
${
  email.secondary
    ? `
        <tr>
          <td align="center" class="px" style="padding:18px 40px 0 40px;font-family:${FONT};font-size:14px;line-height:20px;">
            <a href="${email.secondary.url}" style="color:#9a2030;text-decoration:underline;font-weight:700;">${escapeHtml(email.secondary.label)}</a>
          </td>
        </tr>
`
    : ""
}
        <!-- Pie -->
        <tr>
          <td align="center" class="px" style="padding:44px 40px 36px 40px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #d7d0c9;">
              <tr>
                <td align="center" style="padding-top:24px;font-family:${FONT};font-size:12px;line-height:19px;font-weight:400;color:#5c5454;">
                  <p style="margin:0 0 6px 0;">Viviendo Vino · Tienda en línea · Consumo exclusivo para mayores de edad.</p>
                  <p style="margin:0;">${escapeHtml(email.reason ?? WAITLIST_REASON)}${
                    email.unsubscribeUrl
                      ? `<br>
                  <a href="${email.unsubscribeUrl}" style="color:#5c5454;text-decoration:underline;">Darme de baja</a>`
                      : ""
                  }</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>

      </table>

    </td>
  </tr>
</table>
</body>
</html>
`;

  const h = email.highlight;
  const destacado = h ? [[h.label + ":", h.value, h.sub ? `(${h.sub})` : ""].filter(Boolean).join(" "), ...(h.note ? [h.note] : []), ""] : [];
  const text = [
    email.heading.toUpperCase(),
    "",
    ...(h && !email.highlightDespues ? destacado : []),
    ...email.paragraphs.flatMap((p) => [p, ""]),
    ...(email.cta && email.ctaArriba ? [`${email.cta.label}: ${email.cta.url}`, ...(email.ctaContorno ? [`${email.ctaContorno.label}: ${email.ctaContorno.url}`] : []), ""] : []),
    ...(h && email.highlightDespues ? destacado : []),
    ...(email.items?.length ? [...email.items.map((i) => `- ${i}`), ""] : []),
    ...(email.groups ?? []).flatMap((g) => [g.title.toUpperCase(), ...(g.meta ? [g.meta] : []), ...g.items.map((i) => `- ${i}`), ""]),
    ...(email.totals?.length ? [...email.totals.map((t) => `${t.label}: ${t.value}`), ""] : []),
    ...(email.vinos?.length ? [...(email.vinosTitulo ? [email.vinosTitulo.toUpperCase()] : []), ...email.vinos.map((v) => `- ${v.nombre} (${v.meta}), ${v.precio}: ${v.url}`), ""] : []),
    ...(email.pasos?.length ? [...(email.pasosTitulo ? [email.pasosTitulo.toUpperCase()] : []), ...email.pasos.map((p, i) => `${i + 1}. ${p.titulo}: ${p.texto}`), ""] : []),
    ...(email.extras?.length ? [...(email.extrasTitulo ? [email.extrasTitulo.toUpperCase()] : []), ...email.extras.flatMap((e) => [`${e.titulo}: ${e.texto}`, `${e.label}: ${e.url}`]), ""] : []),
    ...(email.closing ?? []).flatMap((t) => [t, ""]),
    ...(email.signature ? [email.signature, ""] : []),
    ...(email.cta && !email.ctaArriba ? [`${email.cta.label}: ${email.cta.url}`] : []),
    ...(email.secondary ? [`${email.secondary.label}: ${email.secondary.url}`] : []),
    "",
    "--",
    "Viviendo Vino · Tienda en línea · Consumo exclusivo para mayores de edad.",
    email.reason ?? WAITLIST_REASON,
    ...(email.unsubscribeUrl ? [`Darme de baja: ${email.unsubscribeUrl}`] : []),
    "",
  ].join("\n");

  return { html, text };
}
