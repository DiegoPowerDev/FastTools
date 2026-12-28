"use client";
// Informe completo del analizador: SEO, metadatos y vista previa al compartir.
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Check, Copy, X } from "lucide-react";


const hostOf = (u) => {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return u;
  }
};

function Row({ ok, warn, title, detail }) {
  const Icon = ok ? Check : warn ? AlertTriangle : X;
  return (
    <li className="flex items-start gap-2 rounded-[3px] bg-black/30 px-2 py-1.5">
      <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${ok ? "text-ft-ok" : warn ? "text-ft-warn" : "text-ft-danger"}`} aria-label={ok ? "Correcto" : warn ? "Mejorable" : "Falla"} />
      <span className="min-w-0">
        <span className="block text-ft-ink/90">{title}</span>
        {detail && <span className="block break-words text-[11px] text-ft-ink/50">{detail}</span>}
      </span>
    </li>
  );
}

const Label = ({ children }) => <div className="mb-1.5 text-[10px] uppercase tracking-widest text-ft-ink/40">{children}</div>;

// Lista de comprobaciones SEO (se usa también para la puntuación)
export function seoChecks(o) {
  const r = o.report || {};
  const t = o.title?.length || 0;
  const d = o.description?.length || 0;
  const levels = (r.outline || []).map((h) => h.level);
  const skipped = levels.some((l, i) => i > 0 && l > levels[i - 1] + 1);
  const ogMissing = ["title", "description", "image"].filter((k) => !o.og[k]).map((k) => `og:${k}`);
  return [
    { ok: t >= 10 && t <= 60, warn: t > 60, title: "Título", detail: o.title ? `${t} caracteres (ideal 10–60): “${o.title}”` : "Falta la etiqueta <title>" },
    { ok: d >= 50 && d <= 160, warn: d > 0, title: "Meta descripción", detail: o.description ? `${d} caracteres (ideal 50–160)` : "Falta meta description" },
    { ok: o.headings.h1 === 1, warn: o.headings.h1 > 1, title: "Un único H1", detail: `${o.headings.h1} × H1${o.firstH1 ? ` · “${o.firstH1}”` : ""}` },
    { ok: levels.length > 0 && !skipped, warn: skipped, title: "Jerarquía de encabezados", detail: skipped ? "Hay saltos de nivel (p. ej. de H2 a H4)" : levels.length ? "Sin saltos de nivel" : "No hay encabezados" },
    { ok: !!o.canonical, title: "URL canónica", detail: o.canonical || "Falta <link rel=\"canonical\">" },
    { ok: !!o.lang, title: "Idioma declarado", detail: o.lang ? `lang="${o.lang}"` : "Falta el atributo lang en <html>" },
    { ok: o.viewport, title: "Viewport móvil" },
    { ok: o.imagesWithoutAlt === 0, warn: o.imagesWithoutAlt > 0 && o.imagesWithoutAlt < 5, title: "Texto alternativo en imágenes", detail: o.imagesWithoutAlt ? `${o.imagesWithoutAlt} imágenes sin alt` : "Todas tienen alt" },
    { ok: !!o.og.title && !!o.og.image && !!o.og.description, warn: !!o.og.title || !!o.og.image, title: "Open Graph completo", detail: ogMissing.length ? `Falta: ${ogMissing.join(", ")}` : "title, description e image" },
    { ok: !!o.og.twitterCard, title: "Tarjeta de X / Twitter", detail: o.og.twitterCard || "Falta twitter:card" },
    { ok: (r.jsonLd || []).length > 0, warn: true, title: "Datos estructurados (JSON-LD)", detail: r.jsonLd?.length ? r.jsonLd.join(", ") : "Ninguno" },
    { ok: !!r.robots && !r.robotsBlocksAll, warn: !r.robots, title: "robots.txt", detail: r.robots ? (r.robotsBlocksAll ? "Bloquea todo el sitio (Disallow: /)" : "Presente") : "No encontrado" },
    { ok: !!r.sitemap, warn: true, title: "Sitemap", detail: r.sitemap || "No encontrado" },
    { ok: !r.noindex, title: "Indexable", detail: r.noindex ? "La página pide no indexarse (noindex)" : "Sin noindex" },
    { ok: !!r.https, title: "HTTPS" },
    { ok: !!r.encoding, warn: true, title: "Compresión", detail: r.encoding ? r.encoding : "Sin gzip/br en el HTML" },
    { ok: (r.words || 0) >= 300, warn: (r.words || 0) >= 100, title: "Contenido", detail: `${r.words ?? 0} palabras visibles` },
  ];
}

export function SeoReport({ o, textTheme, wide }) {
  const checks = seoChecks(o);
  const passed = checks.filter((c) => c.ok).length;
  const score = Math.round((passed / checks.length) * 100);
  const outline = o.report?.outline || [];
  return (
    <div className={`grid gap-4 font-mono text-xs ${wide ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
      <div>
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-black" style={{ outline: `3px solid ${textTheme}`, outlineOffset: -3 }} aria-label={`Puntuación SEO ${score} de 100`}>
            {score}
          </div>
          <div>
            <div className="font-display text-sm font-bold">Puntuación SEO</div>
            <div className="text-ft-ink/50">
              {passed} de {checks.length} comprobaciones superadas
            </div>
          </div>
        </div>
        <ul className="flex flex-col gap-1">
          {checks.map((c) => (
            <Row key={c.title} {...c} warn={!c.ok && c.warn} />
          ))}
        </ul>
      </div>
      <div>
        <Label>Estructura de encabezados</Label>
        {outline.length ? (
          <ol className="flex flex-col gap-0.5">
            {outline.map((h, i) => {
              const skip = i > 0 && h.level > outline[i - 1].level + 1;
              return (
                <li key={i} style={{ paddingLeft: (h.level - 1) * 14 }} className="flex gap-2">
                  <span className={`shrink-0 rounded-[2px] px-1 text-[10px] font-bold ${skip ? "bg-ft-warn text-black" : "bg-white/10"}`} title={skip ? "Salta un nivel" : undefined}>
                    H{h.level}
                  </span>
                  <span className="truncate text-ft-ink/80" title={h.text}>
                    {h.text}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-ft-ink/40">Sin encabezados</p>
        )}
        {o.report?.hreflang?.length > 0 && (
          <div className="mt-4">
            <Label>Idiomas alternativos (hreflang)</Label>
            <div className="flex flex-wrap gap-1">
              {o.report.hreflang.map((l) => (
                <span key={l} className="rounded-[3px] border border-white/15 px-1.5 py-0.5">
                  {l}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function MetaReport({ o, wide }) {
  const r = o.report || {};
  const sec = r.security || {};
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };
  const tags = r.metaTags || [];
  const asHtml = tags.map((t) => (t.key === "charset" ? `<meta charset="${t.value}">` : `<meta ${/^(og|article|fb|product):/.test(t.key) ? "property" : "name"}="${t.key}" content="${t.value.replace(/"/g, "&quot;")}">`)).join("\n");
  return (
    <div className={`grid gap-4 font-mono text-xs ${wide ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : ""}`}>
      <div className="min-w-0">
        <div className="mb-1.5 flex items-center justify-between">
          <Label>Etiquetas meta ({tags.length})</Label>
          {tags.length > 0 && (
            <button type="button" onClick={() => copy(asHtml)} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[10px] uppercase hover:bg-white/10">
              <Copy className="h-3 w-3" /> Copiar HTML
            </button>
          )}
        </div>
        <div className="overflow-hidden rounded-[4px] border border-white/10">
          <table className="w-full table-fixed">
            <tbody>
              {tags.map((t, i) => (
                <tr key={i} className="border-t border-white/5 first:border-0 align-top">
                  <td className="w-[38%] break-words bg-black/40 px-2 py-1 text-ft-ink/60">{t.key}</td>
                  <td className="break-words px-2 py-1 text-ft-ink/90">{t.value || <span className="text-ft-ink/30">(vacío)</span>}</td>
                </tr>
              ))}
              {!tags.length && (
                <tr>
                  <td className="px-2 py-3 text-center text-ft-ink/40">La página no tiene etiquetas meta</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div>
          <Label>Cabeceras de seguridad</Label>
          <ul className="flex flex-col gap-1">
            <Row ok={sec.hsts} title="Strict-Transport-Security" detail="Obliga a usar HTTPS" />
            <Row ok={sec.csp} warn title="Content-Security-Policy" detail="Limita scripts y recursos de terceros" />
            <Row ok={sec.frame} title="Protección contra iframes" detail="X-Frame-Options o frame-ancestors" />
            <Row ok={sec.nosniff} title="X-Content-Type-Options: nosniff" />
            <Row ok={sec.referrer} warn title="Referrer-Policy" />
            <Row ok={sec.permissions} warn title="Permissions-Policy" />
          </ul>
        </div>
        <div>
          <Label>Servidor y documento</Label>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {[
              ["Servidor", r.server],
              ["Compresión", r.encoding],
              ["Charset", r.charset],
              ["Idioma", o.lang],
              ["Manifiesto PWA", r.manifest ? "Sí" : "No"],
              ["Icono Apple", r.appleIcon ? "Sí" : "No"],
              ["Color de tema", o.themeColor],
              ["Robots", o.robots],
              ["Canónica", o.canonical],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ft-ink/50">{k}</dt>
                <dd className="break-all text-ft-ink/90">{v || <span className="text-ft-ink/30">—</span>}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}

// Mide la imagen de og:image en el navegador para avisar si es pequeña
function useImageSize(src) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    setSize(null);
    if (!src) return;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => setSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => setSize({ error: true });
    img.src = src;
  }, [src]);
  return size;
}

function Thumb({ src, className = "", ratio = "1.91/1" }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className={`block w-full object-cover ${className}`} style={{ aspectRatio: ratio }} />
  ) : (
    <div className={`flex w-full items-center justify-center bg-white/5 text-[10px] text-ft-ink/30 ${className}`} style={{ aspectRatio: ratio }}>
      sin imagen
    </div>
  );
}

// Maquetas genéricas de cómo se ve el enlace al compartirlo en cada red
export function SharePreview({ o, wide }) {
  const og = o.og;
  const title = og.title || o.title || o.url;
  const desc = og.description || o.description || "";
  const image = og.image || og.twitterImage;
  const host = hostOf(og.url || o.url);
  const size = useImageSize(image);
  const small = size && !size.error && (size.w < 600 || size.h < 315);
  const ratio = size && !size.error ? size.w / size.h : null;
  const largeCard = og.twitterCard === "summary_large_image";

  const warnings = [
    !image && "No hay og:image: las redes mostrarán una tarjeta sin imagen.",
    size?.error && "La og:image no se pudo cargar (URL rota o bloqueada).",
    small && `La og:image mide ${size.w}×${size.h}: se recomienda al menos 1200×630.`,
    ratio && (ratio < 1.7 || ratio > 2.1) && `Proporción ${ratio.toFixed(2)}:1; lo ideal es 1,91:1 (se recortará).`,
    !og.title && "Sin og:title: se usa el <title> de la página.",
    !og.description && "Sin og:description: se usa la meta descripción.",
    title.length > 70 && "El título es largo: LinkedIn y WhatsApp lo cortarán.",
  ].filter(Boolean);

  const card = "overflow-hidden rounded-[6px] text-left font-sans";
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1 font-mono text-xs">
        {warnings.length ? warnings.map((w) => <Row key={w} warn title={w} />) : <Row ok title="La tarjeta para compartir está completa" detail={size ? `og:image ${size.w}×${size.h}` : undefined} />}
      </ul>
      <div className={`grid gap-4 ${wide ? "md:grid-cols-2 xl:grid-cols-3" : ""}`}>
        {/* WhatsApp: burbuja de chat con la vista previa encima del enlace */}
        <figure className="flex flex-col gap-1">
          <figcaption className="font-mono text-[10px] uppercase tracking-widest text-white/40">WhatsApp</figcaption>
          <div className="rounded-[8px] bg-[#0b141a] p-3">
            <div className="ml-auto max-w-[330px] rounded-[8px] bg-[#005c4b] p-1 text-[13px] text-white">
              <div className={`${card} rounded-[6px] bg-[#025144]`}>
                <Thumb src={image} />
                <div className="px-2 py-1.5">
                  <div className="line-clamp-2 font-semibold leading-snug">{title}</div>
                  {desc && <div className="line-clamp-2 text-[12px] text-white/70">{desc}</div>}
                  <div className="text-[11px] text-white/50">{host}</div>
                </div>
              </div>
              <div className="break-all px-1 pt-1 text-[#53bdeb] underline">{o.url}</div>
              <div className="px-1 text-right text-[10px] text-white/60">12:30 ✓✓</div>
            </div>
          </div>
        </figure>

        {/* LinkedIn: publicación con imagen ancha, título y dominio */}
        <figure className="flex flex-col gap-1">
          <figcaption className="font-mono text-[10px] uppercase tracking-widest text-white/40">LinkedIn</figcaption>
          <div className="rounded-[8px] bg-[#1b1f23] p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="h-8 w-8 rounded-full bg-white/20" />
              <span className="text-[12px] text-white/80">
                <b className="block text-white">Tu nombre</b>
                <span className="text-white/50">Ahora</span>
              </span>
            </div>
            <div className={`${card} rounded-[4px] bg-[#38434f]`}>
              <Thumb src={image} />
              <div className="px-3 py-2">
                <div className="line-clamp-2 text-[14px] font-semibold text-white">{title}</div>
                <div className="text-[12px] text-white/60">{host}</div>
              </div>
            </div>
          </div>
        </figure>

        {/* X: tarjeta grande (imagen con dominio superpuesto) o resumen con miniatura */}
        <figure className="flex flex-col gap-1">
          <figcaption className="font-mono text-[10px] uppercase tracking-widest text-white/40">X / Twitter · {og.twitterCard || "summary"}</figcaption>
          <div className="rounded-[8px] bg-black p-3 ring-1 ring-white/10">
            {largeCard ? (
              <div className={`${card} relative rounded-[16px] ring-1 ring-white/15`}>
                <Thumb src={og.twitterImage || image} />
                <span className="absolute bottom-2 left-2 rounded-[4px] bg-black/70 px-1.5 text-[12px] text-white">{og.twitterTitle || title}</span>
              </div>
            ) : (
              <div className={`${card} flex rounded-[16px] ring-1 ring-white/15`}>
                <div className="w-28 shrink-0">
                  <Thumb src={og.twitterImage || image} ratio="1/1" />
                </div>
                <div className="min-w-0 border-l border-white/10 px-3 py-2 text-[13px]">
                  <div className="text-white/50">{host}</div>
                  <div className="line-clamp-1 text-white">{og.twitterTitle || title}</div>
                  <div className="line-clamp-2 text-white/50">{og.twitterDescription || desc}</div>
                </div>
              </div>
            )}
            {largeCard && <div className="mt-1 text-[12px] text-white/50">De {host}</div>}
          </div>
        </figure>

        {/* Facebook */}
        <figure className="flex flex-col gap-1">
          <figcaption className="font-mono text-[10px] uppercase tracking-widest text-white/40">Facebook</figcaption>
          <div className={`${card} rounded-[8px] bg-[#242526]`}>
            <Thumb src={image} />
            <div className="bg-[#3a3b3c] px-3 py-2">
              <div className="text-[11px] uppercase text-white/50">{host}</div>
              <div className="line-clamp-2 text-[15px] font-semibold text-white">{title}</div>
              {desc && <div className="line-clamp-1 text-[13px] text-white/60">{desc}</div>}
            </div>
          </div>
        </figure>

        {/* Slack / Discord: barra lateral, sitio, título enlazado y descripción */}
        <figure className="flex flex-col gap-1">
          <figcaption className="font-mono text-[10px] uppercase tracking-widest text-white/40">Slack / Discord</figcaption>
          <div className="rounded-[8px] bg-[#1a1d21] p-3 text-[13px]">
            <div className="flex gap-3 border-l-4 pl-3" style={{ borderColor: o.themeColor || "#ffffff40" }}>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-bold text-white/80">{og.siteName || host}</div>
                <div className="font-bold text-[#1d9bd1]">{title}</div>
                {desc && <div className="line-clamp-3 text-white/70">{desc}</div>}
                {image && (
                  <div className="mt-2 max-w-[300px] overflow-hidden rounded-[6px]">
                    <Thumb src={image} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </figure>

        {/* Google: resultado de búsqueda */}
        <figure className="flex flex-col gap-1">
          <figcaption className="font-mono text-[10px] uppercase tracking-widest text-white/40">Resultado de búsqueda</figcaption>
          <div className="rounded-[8px] bg-[#1f1f1f] p-3 font-sans">
            <div className="flex items-center gap-2">
              {o.favicon && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={o.favicon} alt="" width={18} height={18} referrerPolicy="no-referrer" className="h-[18px] w-[18px] rounded-full bg-white" onError={(e) => (e.currentTarget.style.display = "none")} />
              )}
              <span className="min-w-0 text-[12px] leading-tight">
                <span className="block text-white/90">{og.siteName || host}</span>
                <span className="block truncate text-white/50">{o.canonical || o.url}</span>
              </span>
            </div>
            <div className="mt-1 line-clamp-1 text-[18px] text-[#99c3ff]">{o.title || title}</div>
            <div className="line-clamp-2 text-[13px] text-white/60">{o.description || <span className="italic">Google elegirá un fragmento del contenido</span>}</div>
          </div>
        </figure>
      </div>
      <p className="font-mono text-[10px] text-white/40">Maquetas aproximadas: cada red puede recortar o cachear la tarjeta a su manera.</p>
    </div>
  );
}
