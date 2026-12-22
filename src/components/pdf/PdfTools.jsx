"use client";
import { useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import styles from "../style.module.css";
import { cn } from "@/lib/utils";
import { authFetch } from "@/lib/authFetch";
import { useFireStore } from "@/store/fireStore";
import { Button } from "../ui/button";
import { IconArrowsMaximize, IconArrowsMinimize } from "@tabler/icons-react";
import dynamic from "next/dynamic";
import { useIsMobile } from "@/hooks/useIsMobile";

const PdfOrganizer = dynamic(() => import("./PdfOrganizer"), { ssr: false });

// Operaciones disponibles (Adobe PDF Services)
const OPS = [
  { id: "organize", label: "Organizar", hint: "Ordena, gira, quita, une y divide páginas en tu equipo (sin gastar cuota)", local: true },
  { id: "extract", label: "Extraer texto", hint: "Texto y tablas a Markdown / JSON (ideal para RAG)", accept: ".pdf" },
  { id: "ocr", label: "OCR", hint: "Hace buscable un PDF escaneado", accept: ".pdf" },
  { id: "compress", label: "Comprimir", hint: "Reduce el peso del PDF", accept: ".pdf" },
  { id: "merge", label: "Unir", hint: "Junta varios PDF en uno (en este orden)", accept: ".pdf", multiple: true },
  { id: "split", label: "Dividir", hint: "Separa por número de páginas o por rangos", accept: ".pdf" },
  { id: "export", label: "PDF a Office", hint: "Convierte a Word, Excel, PowerPoint o RTF", accept: ".pdf" },
  { id: "images", label: "PDF a imágenes", hint: "Una imagen por página", accept: ".pdf" },
  {
    id: "create",
    label: "A PDF",
    hint: "Word, Excel, PowerPoint, texto o imagen a PDF",
    accept: ".doc,.docx,.ppt,.pptx,.xls,.xlsx,.rtf,.txt,.jpg,.jpeg,.png,.gif,.bmp,.tif,.tiff",
  },
  { id: "html", label: "Web a PDF", hint: "Guarda una página web pública como PDF" },
];

// Vercel corta cuerpos de ~4,5 MB: por encima se sube directo a R2
const DIRECT_LIMIT = 3.5 * 1024 * 1024;
const USAGE_KEY = "ft-pdf-usage";

const fmtBytes = (n) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;

function monthUsage() {
  try {
    const u = JSON.parse(localStorage.getItem(USAGE_KEY) || "{}");
    const month = new Date().toISOString().slice(0, 7);
    return u.month === month ? u.count : 0;
  } catch {
    return 0;
  }
}
function addUsage() {
  const month = new Date().toISOString().slice(0, 7);
  const count = monthUsage() + 1;
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify({ month, count }));
  } catch {}
  return count;
}

const clickDownload = (href, name) => {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

async function saveFile(file) {
  // Resultado grande: enlace firmado de R2 que ya descarga con su nombre
  if (file.url) return clickDownload(file.url, file.name);
  const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mime }));
  clickDownload(url, file.name);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function uploadLarge(file, uid) {
  const sig = await authFetch("/api/pdf/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uid }),
  });
  if (!sig.ok) throw new Error("No se pudo preparar la subida");
  const { uploadUrl, key, contentType } = await sig.json();
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  }).catch(() => null);
  if (!res?.ok) throw new Error("Falló la subida del archivo");
  return { key, name: file.name };
}

export default function PdfTools({ theme, textTheme, expanded: expandedProp = false, onToggleExpand }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const uid = useFireStore((s) => s.uid);
  const [op, setOp] = useState("extract");
  const [files, setFiles] = useState([]);
  const [url, setUrl] = useState("");
  const [opts, setOpts] = useState({
    locale: "es",
    level: "medium",
    mode: "count",
    pageCount: 1,
    ranges: "1-2, 3",
    format: "docx",
    imageFormat: "jpeg",
  });
  const [busy, setBusy] = useState(null);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [usage, setUsage] = useState(() => (typeof window === "undefined" ? 0 : monthUsage()));
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  const current = OPS.find((o) => o.id === op);
  const set = (k, v) => setOpts((o) => ({ ...o, [k]: v }));

  const pickOp = (id) => {
    setOp(id);
    setResult(null);
    const next = OPS.find((o) => o.id === id);
    if (!next.multiple) setFiles((f) => f.slice(0, 1));
  };

  const addFiles = (list) => {
    const arr = [...(list || [])];
    if (!arr.length) return;
    const exts = (current.accept || "").split(",");
    const valid = arr.filter((f) => exts.some((e) => f.name.toLowerCase().endsWith(e)));
    if (valid.length < arr.length) toast.error("Algún archivo no tiene un formato admitido");
    if (!valid.length) return;
    setResult(null);
    setFiles((prev) => (current.multiple ? [...prev, ...valid] : [valid[0]]));
  };

  const move = (i, d) =>
    setFiles((f) => {
      const next = [...f];
      const j = i + d;
      if (j < 0 || j >= next.length) return f;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const ready =
    op === "html" ? /^https?:\/\/\S+\.\S+/.test(url.trim()) : files.length >= (op === "merge" ? 2 : 1);

  const params = useMemo(() => {
    if (op === "ocr") return { locale: opts.locale };
    if (op === "compress") return { level: opts.level };
    if (op === "split") return { mode: opts.mode, pageCount: opts.pageCount, ranges: opts.ranges };
    if (op === "export") return { format: opts.format };
    if (op === "images") return { format: opts.imageFormat };
    if (op === "html") return { url: url.trim() };
    return {};
  }, [op, opts, url]);

  const runOp = async () => {
    if (!ready || busy) return;
    if (!uid) return toast.error("Inicia sesión para usar la herramienta de PDF");
    setResult(null);
    try {
      const form = new FormData();
      form.append("uid", uid);
      form.append("op", op);
      form.append("params", JSON.stringify(params));
      if (op !== "html") {
        const total = files.reduce((s, f) => s + f.size, 0);
        if (total > DIRECT_LIMIT) {
          const refs = [];
          for (let i = 0; i < files.length; i++) {
            setBusy(`Subiendo ${i + 1}/${files.length}…`);
            refs.push(await uploadLarge(files[i], uid));
          }
          form.append("refs", JSON.stringify(refs));
        } else {
          files.forEach((f) => form.append("files", f));
        }
      }
      setBusy("Procesando con Adobe…");
      const res = await authFetch("/api/pdf", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Error al procesar el PDF");
      setUsage(addUsage());
      setResult(json);
      toast.success(
        json.files?.length > 1 ? `${json.files.length} archivos listos` : "Archivo listo"
      );
    } catch (err) {
      toast.error(err.message || "Error al procesar el PDF");
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const copyMarkdown = async () => {
    await navigator.clipboard.writeText(result.markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const chip = (active) =>
    active
      ? { backgroundColor: textTheme, color: theme }
      : { color: textTheme, outline: `1px solid ${textTheme}40` };
  const field = { color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme };

  return (
    <div
      style={{ border: `2px solid ${theme}`, color: textTheme, backgroundColor: `${theme}90` }}
      className="h-full rounded-xl flex flex-col overflow-hidden"
    >
      <div
        style={{ backgroundColor: theme, color: textTheme }}
        className="relative h-14 shrink-0 flex items-center justify-center w-full"
      >
        <div className="ft-title text-xl font-bold uppercase">PDF</div>
        {onToggleExpand && (
          <button
            type="button"
            onClick={() => {
              // Al ampliar se abre el organizador con vista grande
              if (!expanded && !files.length && !result) pickOp("organize");
              onToggleExpand();
            }}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar: organizador con vista grande de páginas"}
            className="absolute right-2 hidden rounded p-2 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>

      <div
        style={{ "--theme": textTheme }}
        className={cn(
          styles.scrollContainer,
          "flex-1 min-h-0 p-3 flex flex-col gap-3",
          expanded && op === "organize" ? "overflow-hidden" : "overflow-y-auto",
        )}
      >
        {/* Operaciones */}
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Operación">
          {OPS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={op === o.id}
              onClick={() => pickOp(o.id)}
              style={chip(op === o.id)}
              className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase transition-transform hover:-translate-y-px"
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="font-mono text-[11px] opacity-60 -mt-1">{current.hint}</p>

        {/* Organizador local: siempre montado para no perder el trabajo al cambiar de pestaña */}
        <div className={op === "organize" ? "contents" : "hidden"}>
          <PdfOrganizer theme={theme} textTheme={textTheme} expanded={expanded} />
        </div>

        {op === "organize" ? null : op === "html" ? (
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runOp()}
            placeholder="https://ejemplo.com/articulo"
            aria-label="URL de la página"
            style={field}
            className="h-9 w-full rounded px-2 font-mono text-sm placeholder:opacity-30"
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                addFiles(e.dataTransfer.files);
              }}
              style={{ borderColor: drag ? textTheme : `${textTheme}50` }}
              className="ft-drop flex flex-col items-center justify-center gap-1 rounded-[4px] border-2 border-dashed bg-black/30 py-4 text-center"
            >
              <Upload className="h-5 w-5 opacity-70" />
              <span className="text-sm font-semibold">
                {current.multiple ? "Suelta o elige varios PDF" : "Suelta o elige un archivo"}
              </span>
              <span className="font-mono text-[10px] opacity-50">{current.accept}</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              hidden
              accept={current.accept}
              multiple={!!current.multiple}
              onChange={(e) => addFiles(e.target.files)}
            />
            {files.length > 0 && (
              <ul className="flex flex-col gap-1">
                {files.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-center gap-2 rounded-[3px] bg-black/40 px-2 py-1 font-mono text-xs"
                  >
                    <FileText className="h-4 w-4 shrink-0 opacity-60" />
                    <span className="flex-1 truncate" title={f.name}>
                      {current.multiple ? `${i + 1}. ` : ""}
                      {f.name}
                    </span>
                    <span className="opacity-50">{fmtBytes(f.size)}</span>
                    {current.multiple && (
                      <>
                        <button type="button" aria-label="Subir" onClick={() => move(i, -1)} className="opacity-60 hover:opacity-100">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" aria-label="Bajar" onClick={() => move(i, 1)} className="opacity-60 hover:opacity-100">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label="Quitar archivo"
                      onClick={() => setFiles((list) => list.filter((_, j) => j !== i))}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {op !== "organize" && (
        <>
        {/* Opciones */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {op === "ocr" &&
            [["es", "Español"], ["en", "Inglés"]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => set("locale", v)} style={chip(opts.locale === v)} className="rounded-[3px] px-2 py-1">
                {l}
              </button>
            ))}
          {op === "compress" &&
            [["low", "Baja"], ["medium", "Media"], ["high", "Alta"]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => set("level", v)} style={chip(opts.level === v)} className="rounded-[3px] px-2 py-1">
                Compresión {l}
              </button>
            ))}
          {op === "split" && (
            <>
              <button type="button" onClick={() => set("mode", "count")} style={chip(opts.mode === "count")} className="rounded-[3px] px-2 py-1">
                Cada N páginas
              </button>
              <button type="button" onClick={() => set("mode", "ranges")} style={chip(opts.mode === "ranges")} className="rounded-[3px] px-2 py-1">
                Por rangos
              </button>
              {opts.mode === "count" ? (
                <input
                  type="number"
                  min={1}
                  value={opts.pageCount}
                  onChange={(e) => set("pageCount", e.target.value)}
                  aria-label="Páginas por archivo"
                  style={field}
                  className="h-7 w-16 rounded px-2"
                />
              ) : (
                <input
                  value={opts.ranges}
                  onChange={(e) => set("ranges", e.target.value)}
                  placeholder="1-3, 5, 8-"
                  aria-label="Rangos de páginas"
                  style={field}
                  className="h-7 w-32 rounded px-2"
                />
              )}
            </>
          )}
          {op === "export" &&
            [["docx", "Word"], ["xlsx", "Excel"], ["pptx", "PowerPoint"], ["rtf", "RTF"]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => set("format", v)} style={chip(opts.format === v)} className="rounded-[3px] px-2 py-1">
                {l}
              </button>
            ))}
          {op === "images" &&
            [["jpeg", "JPG"], ["png", "PNG"]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => set("imageFormat", v)} style={chip(opts.imageFormat === v)} className="rounded-[3px] px-2 py-1">
                {l}
              </button>
            ))}
        </div>

        <Button
          onClick={runOp}
          disabled={!ready || !!busy}
          style={{ color: theme, backgroundColor: textTheme }}
          className="h-9 font-semibold flex items-center gap-2 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {busy || "PROCESAR"}
        </Button>

        {/* Resultado */}
        {result && (
          <div className="flex flex-col gap-2">
            {result.before != null && (
              <p className="font-mono text-xs">
                {fmtBytes(result.before)} → {fmtBytes(result.after)}{" "}
                <span className="opacity-60">
                  ({Math.round((1 - result.after / result.before) * 100)}% menos)
                </span>
              </p>
            )}
            <ul className="flex flex-col gap-1">
              {result.files.map((f) => (
                <li key={f.name} className="flex items-center gap-2 rounded-[3px] bg-black/50 px-2 py-1 font-mono text-xs">
                  <FileText className="h-4 w-4 shrink-0 opacity-60" />
                  <span className="flex-1 truncate" title={f.name}>{f.name}</span>
                  <span className="opacity-50">{fmtBytes(f.size)}</span>
                  <button
                    type="button"
                    aria-label={`Descargar ${f.name}`}
                    onClick={() => saveFile(f).catch(() => toast.error("No se pudo descargar"))}
                    className="opacity-70 hover:opacity-100"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            {result.files.length > 1 && (
              <button
                type="button"
                onClick={async () => {
                  for (const f of result.files) await saveFile(f);
                }}
                style={chip(false)}
                className="self-start rounded-[3px] px-2 py-1 font-mono text-[11px] uppercase"
              >
                Descargar todo
              </button>
            )}
            {result.markdown != null && (
              <div className="relative">
                <button
                  type="button"
                  onClick={copyMarkdown}
                  aria-label="Copiar Markdown"
                  className="absolute right-2 top-2 rounded bg-black/60 p-1 opacity-70 hover:opacity-100"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-[4px] bg-black/60 p-2 pr-9 font-mono text-[11px] leading-relaxed">
                  {result.markdown.slice(0, 20000) || "(El PDF no tiene texto extraíble: prueba antes con OCR)"}
                </pre>
              </div>
            )}
          </div>
        )}
        </>
        )}
      </div>

      <div className="shrink-0 px-3 py-1.5 font-mono text-[10px] opacity-50 flex justify-between">
        <span>{op === "organize" ? "En tu equipo · no sube nada" : "Adobe PDF Services"}</span>
        {op !== "organize" && <span>{usage} usadas este mes en este equipo · ~500 gratis/mes</span>}
      </div>
    </div>
  );
}
