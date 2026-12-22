import { safeFetch } from "@/lib/safeUrl";
import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { buildContext, detectTech, hasAppTech, bundleCandidates } from "@/lib/techDetect";

const MAX_RESOURCES = 300;
const MAX_STYLESHEETS = 8;
const MAX_HTML_BYTES = 5 * 1024 * 1024;

const FONT_RE = /\.(woff2?|ttf|otf|eot)(\?|#|$)/i;
const IMG_RE = /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)(\?|#|$)/i;
const VIDEO_RE = /\.(mp4|webm|ogv|mov|m3u8)(\?|#|$)/i;
const AUDIO_RE = /\.(mp3|wav|ogg|m4a|aac|flac)(\?|#|$)/i;

const typeFromUrl = (u, fallback) =>
  FONT_RE.test(u) ? "font" : VIDEO_RE.test(u) ? "video" : AUDIO_RE.test(u) ? "audio" : IMG_RE.test(u) ? "image" : fallback;

const fileName = (u, fallback) => {
  try {
    const name = decodeURIComponent(new URL(u).pathname.split("/").pop() || "");
    return name || fallback;
  } catch {
    return fallback;
  }
};

// "a.jpg 1x, b.jpg 2x" / "a.jpg 400w, b.jpg 800w" → URL del candidato más grande
function largestFromSrcset(srcset) {
  const best = srcset
    .split(",")
    .map((c) => c.trim().split(/\s+/))
    .filter(([u]) => u)
    .map(([u, d = "1x"]) => ({ u, n: parseFloat(d) || 1 }))
    .sort((a, b) => b.n - a.n)[0];
  return best?.u;
}

function cssUrls(css) {
  const out = [];
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let m;
  while ((m = re.exec(css))) out.push(m[2]);
  return out;
}

const BUNDLE_BYTES = 1.5 * 1024 * 1024;
const BUNDLE_TIMEOUT_MS = 4000;

// Tecnologías: primero con el HTML, cabeceras y cookies; si no aparece el
// framework, se leen los bundles JS propios del sitio (donde dejan su firma).
async function detectStack($, html, headers, pageUrl) {
  let ctx = buildContext({ html, $, headers });
  let stack = detectTech(ctx);
  if (!hasAppTech(stack)) {
    const texts = await Promise.all(
      bundleCandidates($, pageUrl).map(async (url) => {
        try {
          const res = await safeFetch(url, { signal: AbortSignal.timeout(BUNDLE_TIMEOUT_MS) });
          if (!res.ok) return "";
          return (await res.text()).slice(0, BUNDLE_BYTES);
        } catch {
          return "";
        }
      })
    );
    const bundles = texts.join("\n");
    if (bundles) {
      ctx = { ...ctx, bundles };
      stack = detectTech(ctx);
    }
  }
  return stack;
}

async function analyze(rawUrl) {
  const target = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const started = performance.now();
  const response = await safeFetch(target, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; FastToolsAnalyzer/1.0)", Accept: "text/html,*/*" },
  });
  const html = (await response.text()).slice(0, MAX_HTML_BYTES);
  const ms = Math.round(performance.now() - started);
  const finalUrl = response.url || target;
  const $ = cheerio.load(html);

  const resources = new Map();
  const add = (href, type, base = finalUrl) => {
    if (!href || resources.size >= MAX_RESOURCES) return;
    href = href.trim();
    if (!href || href.startsWith("data:") || href.startsWith("blob:") || href.startsWith("#")) return;
    let full;
    try {
      full = new URL(href, base).href;
    } catch {
      return;
    }
    if (!/^https?:/.test(full) || resources.has(full)) return;
    const t = type ?? typeFromUrl(full, null);
    if (!t) return;
    resources.set(full, { type: t, url: full, filename: fileName(full, `${t}-${resources.size + 1}`) });
  };

  // Imágenes (incluye lazy-load y srcset)
  $("img").each((_, el) => {
    const $el = $(el);
    const srcset = $el.attr("srcset") || $el.attr("data-srcset");
    add(srcset ? largestFromSrcset(srcset) : null, "image");
    add($el.attr("src") || $el.attr("data-src") || $el.attr("data-lazy-src"), "image");
  });
  $("picture source[srcset]").each((_, el) => add(largestFromSrcset($(el).attr("srcset")), "image"));
  $('meta[property="og:image"], meta[name="twitter:image"]').each((_, el) => add($(el).attr("content"), "image"));
  $('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"]').each((_, el) =>
    add($(el).attr("href"), "image")
  );
  $("[style*='url(']").each((_, el) => cssUrls($(el).attr("style")).forEach((u) => add(u)));

  // Video y audio
  $("video, video source").each((_, el) => {
    add($(el).attr("src"), "video");
    add($(el).attr("poster"), "image");
  });
  $("audio, audio source").each((_, el) => add($(el).attr("src"), "audio"));
  $('meta[property="og:video"]').each((_, el) => add($(el).attr("content"), "video"));

  // Fuentes e imágenes de CSS: <style> inline + hojas enlazadas (resueltas respecto a su propia URL)
  $("style").each((_, el) => cssUrls($(el).html() || "").forEach((u) => add(u)));
  $('link[rel="preload"][as="font"]').each((_, el) => add($(el).attr("href"), "font"));

  const sheets = $('link[rel="stylesheet"]')
    .map((_, el) => $(el).attr("href"))
    .get()
    .filter(Boolean)
    .slice(0, MAX_STYLESHEETS);
  await Promise.all(
    sheets.map(async (href) => {
      try {
        const sheetUrl = new URL(href, finalUrl).href;
        const res = await safeFetch(sheetUrl);
        if (!res.ok) return;
        cssUrls((await res.text()).slice(0, 2 * 1024 * 1024)).forEach((u) => add(u, null, sheetUrl));
      } catch {
        // Hoja inaccesible: se ignora
      }
    })
  );

  const meta = (sel) => $(sel).attr("content")?.trim() || null;
  const abs = (u) => {
    try {
      return u ? new URL(u, finalUrl).href : null;
    } catch {
      return null;
    }
  };

  // Informe completo: SEO, metadatos, datos estructurados y cabeceras
  const metaTags = $("meta")
    .map((_, el) => {
      const $el = $(el);
      const key = $el.attr("name") || $el.attr("property") || $el.attr("http-equiv") || ($el.attr("charset") ? "charset" : null);
      const value = $el.attr("content") ?? $el.attr("charset") ?? "";
      return key ? { key: key.slice(0, 80), value: String(value).slice(0, 400) } : null;
    })
    .get()
    .filter(Boolean)
    .slice(0, 120);
  const outline = $("h1, h2, h3, h4")
    .map((_, el) => ({ level: Number(el.tagName.slice(1)), text: $(el).text().replace(/\s+/g, " ").trim().slice(0, 140) }))
    .get()
    .filter((h) => h.text)
    .slice(0, 60);
  const jsonLd = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const walk = (x) => {
        if (!x || typeof x !== "object") return;
        if (Array.isArray(x)) return x.forEach(walk);
        if (x["@type"]) [].concat(x["@type"]).forEach((t) => jsonLd.length < 30 && jsonLd.push(String(t)));
        if (x["@graph"]) walk(x["@graph"]);
      };
      walk(JSON.parse($(el).contents().text()));
    } catch {
      jsonLd.push("(JSON-LD no válido)");
    }
  });
  const bodyText = $("body").clone().find("script, style, noscript, template, svg").remove().end().text().replace(/\s+/g, " ").trim();
  const header = (k) => response.headers.get(k);
  const security = {
    hsts: !!header("strict-transport-security"),
    csp: !!header("content-security-policy"),
    frame: !!header("x-frame-options") || /frame-ancestors/i.test(header("content-security-policy") || ""),
    nosniff: /nosniff/i.test(header("x-content-type-options") || ""),
    referrer: !!header("referrer-policy"),
    permissions: !!header("permissions-policy"),
  };
  const origin = new URL(finalUrl).origin;
  const robots = await safeFetch(`${origin}/robots.txt`, { signal: AbortSignal.timeout(3000) })
    .then(async (r) => (r.ok && /text\/plain/i.test(r.headers.get("content-type") || "") ? (await r.text()).slice(0, 20000) : null))
    .catch(() => null);
  // ¿El grupo "User-agent: *" bloquea todo el sitio?
  let blocksAll = false;
  if (robots) {
    let agents = [];
    let inRules = false;
    for (const raw of robots.split(/\r?\n/)) {
      const line = raw.replace(/#.*/, "").trim();
      const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const [, k, v] = m;
      if (/^user-agent$/i.test(k)) {
        if (inRules) agents = [];
        inRules = false;
        agents.push(v.trim());
      } else {
        inRules = true;
        if (/^disallow$/i.test(k) && v.trim() === "/" && agents.includes("*")) blocksAll = true;
      }
    }
  }
  const sitemapUrl = robots?.match(/^\s*sitemap:\s*(\S+)/im)?.[1] || null;
  const sitemapOk =
    sitemapUrl ||
    (await safeFetch(`${origin}/sitemap.xml`, { method: "HEAD", signal: AbortSignal.timeout(3000) })
      .then((r) => (r.ok ? `${origin}/sitemap.xml` : null))
      .catch(() => null));

  const overview = {
    url: finalUrl,
    status: response.status,
    ms,
    htmlSize: Buffer.byteLength(html),
    title: $("title").first().text().trim() || null,
    description: meta('meta[name="description"]'),
    lang: $("html").attr("lang") || null,
    canonical: abs($('link[rel="canonical"]').attr("href")),
    favicon: abs($('link[rel~="icon"]').first().attr("href")) || abs("/favicon.ico"),
    themeColor: meta('meta[name="theme-color"]'),
    viewport: !!$('meta[name="viewport"]').length,
    robots: meta('meta[name="robots"]'),
    og: {
      title: meta('meta[property="og:title"]'),
      description: meta('meta[property="og:description"]'),
      image: abs(meta('meta[property="og:image"]')),
      siteName: meta('meta[property="og:site_name"]'),
      twitterCard: meta('meta[name="twitter:card"]'),
      type: meta('meta[property="og:type"]'),
      url: abs(meta('meta[property="og:url"]')),
      locale: meta('meta[property="og:locale"]'),
      imageAlt: meta('meta[property="og:image:alt"]'),
      imageWidth: Number(meta('meta[property="og:image:width"]')) || null,
      imageHeight: Number(meta('meta[property="og:image:height"]')) || null,
      twitterTitle: meta('meta[name="twitter:title"]'),
      twitterDescription: meta('meta[name="twitter:description"]'),
      twitterImage: abs(meta('meta[name="twitter:image"]')),
      twitterSite: meta('meta[name="twitter:site"]'),
    },
    report: {
      metaTags,
      outline,
      jsonLd,
      words: bodyText ? bodyText.split(" ").length : 0,
      hreflang: $('link[rel="alternate"][hreflang]')
        .map((_, el) => $(el).attr("hreflang"))
        .get()
        .slice(0, 30),
      manifest: !!$('link[rel="manifest"]').length,
      appleIcon: abs($('link[rel="apple-touch-icon"]').first().attr("href")),
      charset: $("meta[charset]").attr("charset") || null,
      security,
      server: header("server"),
      encoding: header("content-encoding"),
      https: finalUrl.startsWith("https:"),
      robots: robots != null,
      robotsBlocksAll: blocksAll,
      sitemap: sitemapOk,
      noindex: /noindex/i.test(meta('meta[name="robots"]') || "") || /noindex/i.test(header("x-robots-tag") || ""),
    },
    headings: { h1: $("h1").length, h2: $("h2").length, h3: $("h3").length },
    firstH1: $("h1").first().text().trim().slice(0, 140) || null,
    links: {
      internal: $("a[href]").filter((_, el) => {
        try {
          return new URL($(el).attr("href"), finalUrl).host === new URL(finalUrl).host;
        } catch {
          return false;
        }
      }).length,
      total: $("a[href]").length,
    },
    imagesWithoutAlt: $("img:not([alt])").length,
    scripts: $("script[src]").length,
    stylesheets: $('link[rel="stylesheet"]').length,
    stack: await detectStack($, html, response.headers, finalUrl),
  };

  return { overview, resources: [...resources.values()] };
}

export async function POST(request) {
  try {
    const { url } = await request.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "La URL es obligatoria" }, { status: 400 });
    }
    return NextResponse.json(await analyze(url.trim()));
  } catch (error) {
    console.error("Error in extract-resources:", error);
    return NextResponse.json({ error: error.message || "Ocurrió un error desconocido" }, { status: 500 });
  }
}
