import { useEffect, useMemo, useState } from "react";
import styles from "../style.module.css";
import toast from "react-hot-toast";
import {
  Download,
  Image as ImageIcon,
  FileVideo,
  FileCode,
  Music,
  Loader2,
  ExternalLink,
  Copy,
  Search,
  Check,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";

const TYPES = [
  { id: "image", label: "Imágenes", Icon: ImageIcon },
  { id: "font", label: "Fuentes", Icon: FileCode },
  { id: "video", label: "Videos", Icon: FileVideo },
  { id: "audio", label: "Audio", Icon: Music },
];

const RECENT_KEY = "ft-web-recent";

const formatBytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

async function fetchResource(url) {
  const res = await fetch("/api/download-resource", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error("No se pudo obtener el archivo");
  return res.blob();
}

// Vista previa de una fuente: se descarga por el proxy solo al pulsar
function FontPreview({ url, textTheme }) {
  const [family, setFamily] = useState(null);
  const [state, setState] = useState("idle");
  const load = async () => {
    setState("loading");
    try {
      const buf = await (await fetchResource(url)).arrayBuffer();
      const name = `ft-preview-${Math.random().toString(36).slice(2)}`;
      const face = new FontFace(name, buf);
      await face.load();
      document.fonts.add(face);
      setFamily(name);
      setState("done");
    } catch {
      setState("error");
    }
  };
  if (family)
    return (
      <div style={{ fontFamily: family, color: textTheme }} className="truncate text-2xl leading-tight">
        Aa Bb 123 — El veloz murciélago
      </div>
    );
  return (
    <button
      type="button"
      onClick={load}
      disabled={state === "loading"}
      className="font-mono text-[11px] text-white/50 underline-offset-2 hover:text-white hover:underline"
    >
      {state === "loading" ? "Cargando…" : state === "error" ? "Vista previa no disponible" : "Ver fuente"}
    </button>
  );
}

function Check2({ ok, children }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-400" /> : <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />}
      <span className={ok ? "text-white/80" : "text-white/60"}>{children}</span>
    </li>
  );
}

function Overview({ o, theme, textTheme }) {
  const og = o.og;
  const host = (() => {
    try {
      return new URL(o.url).host;
    } catch {
      return o.url;
    }
  })();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 font-mono text-xs">
      {/* Vista previa social */}
      <div className="rounded-[4px] border border-white/10 bg-black/50 overflow-hidden">
        <div className="px-3 pt-2 text-[10px] uppercase tracking-widest text-white/40">Vista previa social</div>
        <div className="m-3 rounded-[4px] border border-white/15 overflow-hidden bg-black">
          {og.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={og.image} alt="" className="w-full aspect-[1.91/1] object-cover bg-white/5" loading="lazy" />
          ) : (
            <div className="w-full aspect-[1.91/1] flex items-center justify-center text-white/30">sin og:image</div>
          )}
          <div className="p-2 font-sans">
            <div className="text-[11px] uppercase text-white/40">{og.siteName || host}</div>
            <div className="font-semibold text-white line-clamp-1">{og.title || o.title || "Sin título"}</div>
            <div className="text-white/60 line-clamp-2 text-xs">{og.description || o.description || "Sin descripción"}</div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          <span
            className="rounded-[3px] px-2 py-1 font-bold text-black"
            style={{ backgroundColor: o.status < 300 ? "#4ade80" : o.status < 400 ? "#facc15" : "#f87171" }}
          >
            {o.status}
          </span>
          <span className="rounded-[3px] border border-white/15 px-2 py-1">{o.ms} ms</span>
          <span className="rounded-[3px] border border-white/15 px-2 py-1">HTML {formatBytes(o.htmlSize)}</span>
          {o.lang && <span className="rounded-[3px] border border-white/15 px-2 py-1">lang={o.lang}</span>}
          {o.themeColor && (
            <span className="flex items-center gap-1 rounded-[3px] border border-white/15 px-2 py-1">
              <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: o.themeColor }} /> {o.themeColor}
            </span>
          )}
        </div>

        {o.stack.length > 0 && (
          <div>
            <div className="mb-1 text-[10px] uppercase tracking-widest text-white/40">Stack</div>
            <div className="flex flex-wrap gap-1">
              {o.stack.map((s) => (
                <span key={s} style={{ backgroundColor: theme, color: textTheme, border: `1px solid ${textTheme}50` }} className="rounded-[3px] px-2 py-0.5">
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1 text-[10px] uppercase tracking-widest text-white/40">Checklist SEO</div>
          <ul className="flex flex-col gap-1">
            <Check2 ok={!!o.title && o.title.length <= 60}>
              Título {o.title ? `(${o.title.length} caracteres)` : "falta"}
            </Check2>
            <Check2 ok={!!o.description && o.description.length >= 50 && o.description.length <= 160}>
              Meta descripción {o.description ? `(${o.description.length} caracteres)` : "falta"}
            </Check2>
            <Check2 ok={o.headings.h1 === 1}>
              {o.headings.h1} × H1 · {o.headings.h2} × H2 · {o.headings.h3} × H3
            </Check2>
            <Check2 ok={!!og.image && !!og.title}>Etiquetas Open Graph</Check2>
            <Check2 ok={!!o.canonical}>URL canónica</Check2>
            <Check2 ok={o.viewport}>Viewport móvil</Check2>
            <Check2 ok={o.imagesWithoutAlt === 0}>
              {o.imagesWithoutAlt ? `${o.imagesWithoutAlt} imágenes sin alt` : "Todas las imágenes tienen alt"}
            </Check2>
          </ul>
        </div>

        <div className="text-white/50">
          {o.links.total} enlaces ({o.links.internal} internos) · {o.scripts} scripts · {o.stylesheets} hojas de estilo
        </div>
      </div>
    </div>
  );
}

export default function WebAnalyzer({ theme, textTheme }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("overview");
  const [query, setQuery] = useState("");
  // Análisis recientes (solo en este navegador)
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem(RECENT_KEY));
      if (Array.isArray(r)) setRecent(r);
    } catch {}
  }, []);
  const remember = (entry) =>
    setRecent((list) => {
      const next = [entry, ...list.filter((x) => x.url !== entry.url)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  const forget = (u) =>
    setRecent((list) => {
      const next = list.filter((x) => x.url !== u);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  const analyze = async (target) => {
    const url_ = String(typeof target === "string" ? target : url).trim();
    if (!url_) return;
    if (url_ !== url) setUrl(url_);
    setLoading(true);
    setData(null);
    setQuery("");
    try {
      const response = await fetch("/api/extract-resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url_ }),
      });
      const json = await response.json().catch(() => ({ error: "El servidor devolvió una respuesta inválida" }));
      setData(response.ok ? json : { error: json.error || "Ocurrió un error desconocido" });
      if (response.ok && json.overview) {
        remember({ url: url_, title: json.overview.title || "", favicon: json.overview.favicon || "", count: json.resources?.length ?? 0, at: Date.now() });
      }
      setTab("overview");
    } catch (error) {
      setData({ error: error.message });
    } finally {
      setLoading(false);
    }
  };

  const download = async (resourceUrl, filename) => {
    const t = toast.loading("Descargando…");
    try {
      const blob = await fetchResource(resourceUrl);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename || "download";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast.success("Descargado", { id: t });
    } catch (e) {
      toast.error(e.message, { id: t });
    }
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("URL copiada");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const counts = useMemo(
    () => (data?.resources ?? []).reduce((acc, r) => ({ ...acc, [r.type]: (acc[r.type] || 0) + 1 }), {}),
    [data]
  );
  const visible = useMemo(() => {
    const q = query.toLowerCase();
    return (data?.resources ?? []).filter((r) => r.type === tab && (!q || r.url.toLowerCase().includes(q)));
  }, [data, tab, query]);

  const tabStyle = (active) =>
    active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };

  return (
    <div
      style={{ border: `2px solid ${theme}`, color: textTheme, backgroundColor: `${theme}90` }}
      className="h-full rounded-xl flex flex-col overflow-hidden"
    >
      <div style={{ backgroundColor: theme, color: textTheme }} className="h-14 shrink-0 items-center justify-center flex w-full">
        <div className="ft-title text-xl font-bold uppercase">ANALIZADOR WEB</div>
      </div>

      <div className="flex gap-2 p-3">
        <input
          type="text"
          value={url}
          aria-label="URL del sitio"
          style={{ color: textTheme, outline: `1px solid ${textTheme}90`, backgroundColor: theme }}
          className="placeholder:opacity-30 w-full font-mono text-sm h-9 p-2 rounded"
          onChange={(e) => setUrl(e.target.value)}
          placeholder="example.com"
          onKeyDown={(e) => e.key === "Enter" && analyze()}
        />
        <Button
          style={{ color: theme, backgroundColor: textTheme }}
          onClick={() => analyze()}
          disabled={loading || !url.trim()}
          className="h-9 font-semibold flex items-center gap-2 disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {loading ? "Analizando" : "ANALIZAR"}
        </Button>
      </div>

      {data?.error && (
        <div className="mx-3 rounded-[4px] border border-red-500/60 bg-red-950/50 p-3 font-mono text-xs text-red-300">
          ⚠ {data.error}
        </div>
      )}

      {!data && !loading && (
        <div className={cn(styles.scrollContainer, "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3")} style={{ "--theme": textTheme }}>
          <div className="font-mono text-[11px] text-white/40">
            SEO y vista previa social · stack tecnológico · imágenes, fuentes, videos y audio de cualquier página pública.
          </div>
          {recent.length > 0 && (
            <div>
              <div className="ft-section-label">Recientes</div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {recent.map((r, i) => (
                  <div key={r.url} style={{ animationDelay: `${i * 40}ms`, border: `1px solid ${textTheme}25` }} className="ft-rise group relative flex items-center gap-2 rounded-[4px] bg-black/40 px-2 py-1.5 transition-transform hover:-translate-y-0.5">
                    <button type="button" onClick={() => analyze(r.url)} title={`Analizar ${r.url}`} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      {r.favicon ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.favicon} alt="" width={16} height={16} referrerPolicy="no-referrer" className="h-4 w-4 shrink-0 rounded-sm" onError={(e) => (e.currentTarget.style.display = "none")} />
                      ) : (
                        <Search className="h-4 w-4 shrink-0 opacity-50" />
                      )}
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate text-xs font-semibold">{r.title || r.url}</span>
                        <span className="block truncate font-mono text-[10px] text-white/40">
                          {r.url} · {r.count} recursos
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={() => forget(r.url)} aria-label={`Quitar ${r.url} de recientes`} className="shrink-0 rounded-[3px] p-1 opacity-0 transition-opacity hover:bg-white/10 group-hover:opacity-70">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {data?.overview && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex flex-wrap gap-1 px-3" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "overview"} onClick={() => setTab("overview")} style={tabStyle(tab === "overview")} className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase">
              Resumen
            </button>
            {TYPES.filter((t) => counts[t.id]).map(({ id, label }) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={tabStyle(tab === id)} className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase">
                {label} ({counts[id]})
              </button>
            ))}
          </div>

          <div
            style={{ "--theme": textTheme }}
            className={cn(styles.scrollContainer, "flex-1 min-h-0 overflow-y-auto p-3")}
          >
            {tab === "overview" ? (
              <Overview o={data.overview} theme={theme} textTheme={textTheme} />
            ) : (
              <>
                <label className="mb-2 flex items-center gap-2 rounded-[3px] bg-black/40 px-2">
                  <Search className="h-4 w-4 opacity-50" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filtrar por nombre o URL…"
                    className="h-8 w-full bg-transparent font-mono text-xs outline-none"
                  />
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
                  {visible.map((r) => {
                    const { Icon } = TYPES.find((t) => t.id === r.type) ?? TYPES[0];
                    return (
                      <div
                        key={r.url}
                        style={{ borderColor: `${textTheme}30` }}
                        className="group flex flex-col gap-1 rounded-[4px] border bg-black/50 p-2 transition-colors hover:border-white/40"
                      >
                        {r.type === "image" ? (
                          <a href={r.url} target="_blank" rel="noopener noreferrer" className="block h-24 rounded-[3px] bg-[repeating-conic-gradient(#1a1a1a_0_25%,#111_0_50%)] bg-[length:12px_12px]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={r.url} alt={r.filename} loading="lazy" className="h-full w-full object-contain" />
                          </a>
                        ) : r.type === "font" ? (
                          <div className="flex h-12 items-center">
                            <FontPreview url={r.url} textTheme={textTheme} />
                          </div>
                        ) : (
                          <div className="flex h-12 items-center justify-center">
                            <Icon className="h-6 w-6 opacity-60" />
                          </div>
                        )}
                        <p className="truncate font-mono text-[11px] text-white/80" title={r.url}>
                          {r.filename}
                        </p>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => download(r.url, r.filename)} title="Descargar" aria-label="Descargar" className="rounded-[3px] p-1.5 hover:bg-white/10">
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => copy(r.url)} title="Copiar URL" aria-label="Copiar URL" className="rounded-[3px] p-1.5 hover:bg-white/10">
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <a href={r.url} target="_blank" rel="noopener noreferrer" title="Abrir en otra pestaña" aria-label="Abrir en otra pestaña" className="rounded-[3px] p-1.5 hover:bg-white/10">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {visible.length === 0 && <div className="py-8 text-center font-mono text-xs text-white/40">Nada coincide con “{query}”</div>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
