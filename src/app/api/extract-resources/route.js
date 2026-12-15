import { safeFetch } from "@/lib/safeUrl";
import { NextResponse } from "next/server";
import * as cheerio from "cheerio";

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

function detectStack($, html, headers) {
  const stack = new Set();
  const gen = $('meta[name="generator"]').attr("content");
  if (gen) stack.add(gen.split(/[\s;]/)[0]);
  if ($("#__NEXT_DATA__").length || html.includes("/_next/static/")) stack.add("Next.js");
  if (html.includes("__NUXT__") || html.includes("/_nuxt/")) stack.add("Nuxt");
  if ($("[data-reactroot], #root").length && html.includes("react")) stack.add("React");
  if ($("[ng-version]").length) stack.add("Angular");
  if (html.includes("/wp-content/")) stack.add("WordPress");
  if (html.includes("cdn.shopify.com")) stack.add("Shopify");
  if (html.includes("_astro/")) stack.add("Astro");
  if (html.includes("data-svelte") || html.includes("/_app/immutable/")) stack.add("SvelteKit");
  if (html.includes("gtag(") || html.includes("googletagmanager.com")) stack.add("Google Analytics");
  if (html.includes("tailwind")) stack.add("Tailwind CSS");
  const server = headers.get("server");
  if (server) stack.add(server.split("/")[0]);
  if (headers.get("x-vercel-id")) stack.add("Vercel");
  if (headers.get("cf-ray")) stack.add("Cloudflare");
  (headers.get("x-powered-by") || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .forEach((x) => stack.add(x));
  return [...stack].slice(0, 12);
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
    stack: detectStack($, html, response.headers),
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
