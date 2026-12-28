"use client";
// Quitar fondo: IA en el navegador (Web Worker) o por color; con clics
// (SlimSAM) se conservan o quitan objetos concretos. Fondos de reemplazo y
// exportación. Las imágenes nunca salen del
// equipo. El modelo solo se descarga cuando el usuario lo pide.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { BrushCleaningIcon, ImageUp } from "lucide-react";
import {
  IconArrowBackUp,
  IconCircleMinus,
  IconCirclePlus,
  IconColorPicker,
  IconCopy,
  IconDownload,
  IconLoader2,
  IconSparkles,
} from "@tabler/icons-react";
import { IconArrowsMaximize, IconArrowsMinimize, IconPhoto, IconStack2 } from "@tabler/icons-react";
import EmptyState from "@/components/ui/emptyState";
import styles from "../style.module.css";
import { useIsMobile } from "@/hooks/useIsMobile";
import ImageBatch, { baseName, canvasToBlob, loadBitmap } from "@/components/images/ImageBatch";
import ZoomView, { CHECKER } from "@/components/images/ZoomView";

const MAX_SIDE = 3072; // resolución de trabajo (y de exportación) máxima
const AI_SIDE = 1024; // tamaño con el que se calcula la máscara
const VIEW_SIDE = 1400; // tamaño de la vista previa
const IDLE_UNLOAD_MS = 3 * 60 * 1000; // liberar el modelo tras 3 min sin uso
const MAX_UNDO = 6;

const MODES = [
  { id: "general", label: "IA general", hint: "Objetos, productos, animales y personas" },
  { id: "people", label: "IA personas", hint: "Retratos: más rápido y ligero" },
  { id: "color", label: "Por color", hint: "Fondos lisos (logos, capturas): instantáneo, sin IA" },
];
const MODEL_INFO = {
  general: { name: "BiRefNet lite", size: "99 MB", file: "https://huggingface.co/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx" },
  people: { name: "MODNet", size: "13 MB", file: "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_fp16.onnx" },
  sam: { name: "SlimSAM", size: "21 MB", file: "https://huggingface.co/Xenova/slimsam-77-uniform/resolve/main/onnx/vision_encoder_fp16.onnx" },
};
const BACKGROUNDS = [
  { id: "none", label: "Transparente" },
  { id: "color", label: "Color" },
  { id: "blur", label: "Desenfoque" },
  { id: "gradient", label: "Degradado" },
];

const isEditable = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
const makeCanvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
const fit = (w, h, max) => {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
};
const hexToRgb = (hex) => {
  const v = hex.replace("#", "");
  const n = parseInt(v.length === 3 ? v.split("").map((x) => x + x).join("") : v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const fmtMB = (n) => `${(n / 1048576).toFixed(0)} MB`;

// Degradado guardado ({ type, angle, stops: [[hex, %]] }) dibujado en un canvas
function paintGradient(ctx, g, w, h) {
  const stops = [...g.stops].sort((a, b) => a[1] - b[1]);
  let grad;
  if (g.type === "radial") {
    grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  } else if (g.type === "conic" && ctx.createConicGradient) {
    grad = ctx.createConicGradient(((g.angle - 90) * Math.PI) / 180, w / 2, h / 2);
  } else {
    // Ángulo CSS: 0° hacia arriba, 90° hacia la derecha
    const a = ((g.angle ?? 90) * Math.PI) / 180;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    grad = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
  }
  stops.forEach(([c, p]) => grad.addColorStop(Math.min(1, Math.max(0, p / 100)), `#${c}`));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

// Máscara por color: distancia RGB al color elegido, con borde suave.
// "Solo desde los bordes": borra únicamente la zona conectada al borde de la
// imagen (así no se agujerea el interior de un logo del mismo color).
function colorMask(data, w, h, rgb, tol, soft, fromEdges) {
  const T = tol * 4.41;
  const S = Math.max(1, soft * 4.41);
  const n = w * h;
  const alpha = new Uint8ClampedArray(n).fill(255);
  const level = (i) => {
    const o = i * 4;
    const d = Math.hypot(data[o] - rgb[0], data[o + 1] - rgb[1], data[o + 2] - rgb[2]);
    return d <= T ? 0 : d >= T + S ? 255 : Math.round(((d - T) / S) * 255);
  };
  if (!fromEdges) {
    for (let i = 0; i < n; i++) alpha[i] = level(i);
    return alpha;
  }
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  const push = (i) => {
    if (seen[i]) return;
    seen[i] = 1;
    const a = level(i);
    if (a < 255) {
      alpha[i] = a;
      queue[tail++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < n - w) push(i + w);
  }
  return alpha;
}

// Pausa el video de fondo mientras la IA trabaja (lo escucha UserBackground)
const heavy = (on) => window.dispatchEvent(new CustomEvent("ft:heavy-task", { detail: on }));

// Opciones del lote: método IA, fondo y formato
function BatchOptions({ value, onChange, status, theme, textTheme }) {
  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  const pct = status?.total ? Math.round((status.loaded / status.total) * 100) : 0;
  return (
    <div className="flex flex-col gap-2 font-mono text-[11px]">
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-16 opacity-60">Método</span>
        {MODES.filter((m) => m.id !== "color").map((m) => (
          <button key={m.id} type="button" title={m.hint} onClick={() => onChange({ ...value, mode: m.id })} style={chip(value.mode === m.id)} className="rounded-[3px] px-2 py-0.5 font-bold">
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-16 opacity-60">Fondo</span>
        {[
          ["none", "Transparente"],
          ["color", "Color"],
        ].map(([v, l]) => (
          <button key={v} type="button" onClick={() => onChange({ ...value, bg: v })} style={chip(value.bg === v)} className="rounded-[3px] px-2 py-0.5">
            {l}
          </button>
        ))}
        {value.bg === "color" && (
          <input type="color" value={value.color} onChange={(e) => onChange({ ...value, color: e.target.value })} aria-label="Color de fondo" className="h-6 w-8 cursor-pointer" />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-16 opacity-60">Formato</span>
        {["png", "webp"].map((f) => (
          <button key={f} type="button" onClick={() => onChange({ ...value, format: f })} style={chip(value.format === f)} className="rounded-[3px] px-2 py-0.5 font-bold uppercase">
            {f}
          </button>
        ))}
      </div>
      {status?.state === "download" && (
        <span role="status" className="opacity-80">
          Descargando modelo {status.total ? `${pct}% · ${fmtMB(status.loaded)} de ${fmtMB(status.total)}` : "…"} (solo la primera vez)
        </span>
      )}
      {status?.state === "working" && <span role="status" className="opacity-60">Quitando el fondo…{status.device === "webgpu" ? " · GPU" : ""}</span>}
      <span className="opacity-50">{MODEL_INFO[value.mode].name} · {MODEL_INFO[value.mode].size} la primera vez</span>
    </div>
  );
}

export default function BackgroundRemover({ theme, textTheme, gradients = [], expanded: expandedProp = false, onToggleExpand }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [batch, setBatch] = useState(false);
  const [batchOpts, setBatchOpts] = useState({ mode: "general", bg: "none", color: "#ffffff", format: "png" });
  const [batchStatus, setBatchStatus] = useState(null);
  const batchWorker = useRef(null);
  const batchJob = useRef(0);
  const [image, setImage] = useState(null); // { name, w, h, url }
  const [mode, setMode] = useState("general");
  const [status, setStatus] = useState({ state: "idle" }); // idle | download | working | done | error
  const [hasMask, setHasMask] = useState(false);
  const [cached, setCached] = useState({});
  const [bg, setBg] = useState({ type: "none", color: "#ffffff", blur: 12, gradient: 0 });
  const [chroma, setChroma] = useState({ color: "#ffffff", tol: 12, soft: 8, edges: true });
  const [picking, setPicking] = useState(false);
  const [clickTool, setClickTool] = useState(null); // null | "keep" | "drop"
  const [undoCount, setUndoCount] = useState(0);
  const [compare, setCompare] = useState(100);
  const [format, setFormat] = useState("png");
  const [dragging, setDragging] = useState(false);

  const origRef = useRef(null); // canvas original (≤ MAX_SIDE)
  const origDataRef = useRef(null); // ImageData del original (para "Quitar color")
  const maskRef = useRef(null); // canvas de máscara (alfa = se conserva)
  const viewRef = useRef(null); // canvas visible
  const tmpRef = useRef(null);
  const workerRef = useRef(null);
  const idleRef = useRef(null);
  const fileRef = useRef(null);
  const drawRaf = useRef(0);
  const jobRef = useRef(0);
  const imageKeyRef = useRef(0); // cambia con cada imagen (el worker guarda su análisis)
  const undoRef = useRef([]); // máscaras anteriores (null = sin máscara)

  const palette = Array.isArray(gradients) ? gradients.filter((g) => g?.stops?.length >= 2) : [];

  /* ---------- dibujo ---------- */
  const composite = useCallback(
    (target, w, h, { checker = false } = {}) => {
      const orig = origRef.current;
      if (!orig) return;
      target.width = w;
      target.height = h;
      const ctx = target.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      if (!maskRef.current) {
        ctx.drawImage(orig, 0, 0, w, h);
        return;
      }
      if (bg.type === "color") {
        ctx.fillStyle = bg.color;
        ctx.fillRect(0, 0, w, h);
      } else if (bg.type === "blur") {
        ctx.save();
        ctx.filter = `blur(${Math.round((bg.blur * w) / 1000)}px)`;
        ctx.drawImage(orig, -w * 0.05, -h * 0.05, w * 1.1, h * 1.1);
        ctx.restore();
      } else if (bg.type === "gradient" && palette[bg.gradient]) {
        paintGradient(ctx, palette[bg.gradient], w, h);
      } else if (checker) {
        // nada: el tablero lo pone el CSS detrás del canvas
      }
      const tmp = tmpRef.current || (tmpRef.current = document.createElement("canvas"));
      tmp.width = w;
      tmp.height = h;
      const t = tmp.getContext("2d");
      t.clearRect(0, 0, w, h);
      t.drawImage(orig, 0, 0, w, h);
      t.globalCompositeOperation = "destination-in";
      t.drawImage(maskRef.current, 0, 0, w, h);
      t.globalCompositeOperation = "source-over";
      ctx.drawImage(tmp, 0, 0);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bg, gradients]
  );

  const redraw = useCallback(() => {
    cancelAnimationFrame(drawRaf.current);
    drawRaf.current = requestAnimationFrame(() => {
      const orig = origRef.current;
      if (!orig || !viewRef.current) return;
      // Ampliado: a resolución completa para revisar bordes con zoom
      const [w, h] = fit(orig.width, orig.height, expanded ? MAX_SIDE : VIEW_SIDE);
      composite(viewRef.current, w, h, { checker: true });
    });
  }, [composite, expanded]);

  useEffect(() => {
    redraw();
  }, [redraw, image, hasMask, batch]);

  // Lote: un worker propio, una imagen cada vez
  useEffect(() => () => batchWorker.current?.terminate(), []);
  const processBatch = async (file, signal) => {
    const bmp = await loadBitmap(file);
    const [w, h] = fit(bmp.width, bmp.height, MAX_SIDE);
    const orig = makeCanvas(w, h);
    orig.getContext("2d").drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const [sw, sh] = fit(w, h, AI_SIDE);
    const small = makeCanvas(sw, sh);
    const sctx = small.getContext("2d");
    sctx.drawImage(orig, 0, 0, sw, sh);
    const pixels = sctx.getImageData(0, 0, sw, sh).data.buffer;
    if (!batchWorker.current) batchWorker.current = new Worker(new URL("./bgremove.worker.js", import.meta.url), { type: "module" });
    const worker = batchWorker.current;
    const id = ++batchJob.current;
    const { mask, width, height } = await new Promise((resolve, reject) => {
      const onAbort = () => {
        worker.terminate();
        batchWorker.current = null;
        reject(new Error("Cancelado"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      worker.onmessage = ({ data }) => {
        if (data.id !== undefined && data.id !== id) return;
        if (data.type === "progress") setBatchStatus({ state: "download", loaded: data.loaded, total: data.total });
        else if (data.type === "working") setBatchStatus({ state: "working", device: data.device });
        else if (data.type === "done") {
          signal?.removeEventListener("abort", onAbort);
          setBatchStatus(null);
          setCached((c) => ({ ...c, [batchOpts.mode]: true }));
          resolve(data);
        } else if (data.type === "error") {
          signal?.removeEventListener("abort", onAbort);
          setBatchStatus(null);
          worker.terminate();
          batchWorker.current = null;
          reject(new Error(data.message || "No se pudo quitar el fondo"));
        }
      };
      worker.onerror = (e) => {
        setBatchStatus(null);
        batchWorker.current = null;
        reject(new Error(e.message || "Error del proceso"));
      };
      worker.postMessage({ type: "run", id, model: batchOpts.mode, pixels, width: sw, height: sh }, [pixels]);
    });
    // Máscara -> tamaño de trabajo y composición
    const alpha = new Uint8ClampedArray(mask);
    const m = makeCanvas(width, height);
    const mctx = m.getContext("2d");
    const img = mctx.createImageData(width, height);
    for (let i = 0; i < width * height; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
      img.data[i * 4 + 3] = alpha[i];
    }
    mctx.putImageData(img, 0, 0);
    const cut = makeCanvas(w, h);
    const cctx = cut.getContext("2d");
    cctx.drawImage(orig, 0, 0);
    cctx.globalCompositeOperation = "destination-in";
    cctx.imageSmoothingQuality = "high";
    cctx.drawImage(m, 0, 0, w, h);
    let out = cut;
    if (batchOpts.bg === "color") {
      out = makeCanvas(w, h);
      const o = out.getContext("2d");
      o.fillStyle = batchOpts.color;
      o.fillRect(0, 0, w, h);
      o.drawImage(cut, 0, 0);
    }
    const blob = await canvasToBlob(out, batchOpts.format === "webp" ? "image/webp" : "image/png", 0.95);
    if (!blob) throw new Error("No se pudo crear la imagen");
    return { blob, name: `${baseName(file.name)}-sin-fondo.${batchOpts.format}` };
  };

  /* ---------- carga de imagen ---------- */
  const loadFile = useCallback((file) => {
    if (!file || !file.type?.startsWith("image/")) return toast.error("Elige una imagen");
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const [w, h] = fit(img.naturalWidth, img.naturalHeight, MAX_SIDE);
      const c = makeCanvas(w, h);
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      origRef.current = c;
      origDataRef.current = null;
      maskRef.current = null;
      imageKeyRef.current++;
      undoRef.current = [];
      setUndoCount(0);
      setClickTool(null);
      setHasMask(false);
      setCompare(100);
      setStatus({ state: "idle" });
      setImage((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { name: (file.name || "imagen").replace(/\.[^/.]+$/, ""), w, h, url, natural: [img.naturalWidth, img.naturalHeight] };
      });
      if (img.naturalWidth > MAX_SIDE || img.naturalHeight > MAX_SIDE) toast(`Se trabajará a ${w}×${h} px`, { icon: "ℹ️" });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("No se pudo abrir la imagen");
    };
    img.src = url;
  }, []);

  // Pegar con Ctrl/⌘ V (si no estás escribiendo en un campo)
  useEffect(() => {
    const onPaste = (e) => {
      if (isEditable(document.activeElement)) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) loadFile(item.getAsFile());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile]);

  // ¿El modelo ya está en la caché del navegador? (entonces no se pregunta)
  useEffect(() => {
    if (typeof caches === "undefined") return;
    caches
      .open("transformers-cache")
      .then(async (c) => {
        const entries = await Promise.all(Object.entries(MODEL_INFO).map(async ([k, m]) => [k, !!(await c.match(m.file))]));
        setCached(Object.fromEntries(entries));
      })
      .catch(() => {});
  }, [status.state]);

  // Liberar todo al cerrar la herramienta
  useEffect(
    () => () => {
      workerRef.current?.terminate();
      clearTimeout(idleRef.current);
      heavy(false);
    },
    []
  );
  useEffect(() => () => image?.url && URL.revokeObjectURL(image.url), [image]);

  /* ---------- máscara ---------- */
  const pushUndo = () => {
    const cur = maskRef.current;
    let copy = null;
    if (cur) {
      copy = makeCanvas(cur.width, cur.height);
      copy.getContext("2d").drawImage(cur, 0, 0);
    }
    undoRef.current = [...undoRef.current.slice(-(MAX_UNDO - 1)), copy];
    setUndoCount(undoRef.current.length);
  };
  const undo = () => {
    if (!undoRef.current.length) return;
    const prev = undoRef.current.pop();
    setUndoCount(undoRef.current.length);
    maskRef.current = prev;
    setHasMask(!!prev);
    redraw();
  };

  // Alfa (w×h) -> canvas al tamaño de trabajo, suavizado
  const alphaToCanvas = (alpha, w, h) => {
    const small = makeCanvas(w, h);
    const sctx = small.getContext("2d");
    const data = sctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = 255;
      data.data[i * 4 + 3] = alpha[i];
    }
    sctx.putImageData(data, 0, 0);
    const orig = origRef.current;
    const mask = makeCanvas(orig.width, orig.height);
    const mctx = mask.getContext("2d");
    mctx.imageSmoothingQuality = "high";
    mctx.drawImage(small, 0, 0, orig.width, orig.height);
    return mask;
  };

  const setMaskFromAlpha = (alpha, w, h) => {
    const mask = alphaToCanvas(alpha, w, h);
    if (maskRef.current) pushUndo();
    maskRef.current = mask;
    setHasMask(true);
    setCompare(100);
    redraw();
  };

  // Suma (conservar) o resta (quitar) el objeto elegido con un clic
  const applyObject = (alpha, w, h, keep) => {
    const obj = alphaToCanvas(alpha, w, h);
    const orig = origRef.current;
    pushUndo();
    let mask = maskRef.current;
    if (!mask) {
      mask = makeCanvas(orig.width, orig.height);
      // Quitar sin máscara previa: se parte de la imagen completa
      if (!keep) {
        const c = mask.getContext("2d");
        c.fillStyle = "#fff";
        c.fillRect(0, 0, mask.width, mask.height);
      }
    }
    const ctx = mask.getContext("2d");
    ctx.globalCompositeOperation = keep ? "source-over" : "destination-out";
    ctx.drawImage(obj, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    maskRef.current = mask;
    setHasMask(true);
    redraw();
  };

  const getWorker = () => {
    if (!workerRef.current) {
      workerRef.current = new Worker(new URL("./bgremove.worker.js", import.meta.url), { type: "module" });
    }
    return workerRef.current;
  };
  const scheduleUnload = () => {
    clearTimeout(idleRef.current);
    idleRef.current = setTimeout(() => {
      workerRef.current?.terminate();
      workerRef.current = null;
    }, IDLE_UNLOAD_MS);
  };

  // Escucha al worker para un trabajo; onDone recibe la máscara
  const listen = (worker, id, source, onDone) => {
    worker.onmessage = ({ data }) => {
      if (data.id !== undefined && data.id !== id) return;
      if (data.type === "progress") setStatus({ state: "download", source, loaded: data.loaded, total: data.total });
      else if (data.type === "working") setStatus({ state: "working", source, device: data.device, step: data.step });
      else if (data.type === "done") {
        heavy(false);
        setStatus({ state: "done", source, ms: data.ms, device: data.device });
        onDone(new Uint8ClampedArray(data.mask), data.width, data.height);
        scheduleUnload();
      } else if (data.type === "error") {
        heavy(false);
        setStatus({ state: "error", source, message: data.message });
        toast.error(source === "sam" ? "No se pudo recortar el objeto" : "No se pudo quitar el fondo");
        workerRef.current?.terminate();
        workerRef.current = null;
      }
    };
    worker.onerror = (e) => {
      heavy(false);
      setStatus({ state: "error", source, message: e.message || "Error del proceso" });
      workerRef.current = null;
    };
  };

  // Imagen reducida para la IA
  const smallPixels = () => {
    const orig = origRef.current;
    const [w, h] = fit(orig.width, orig.height, AI_SIDE);
    const small = makeCanvas(w, h);
    const sctx = small.getContext("2d");
    sctx.drawImage(orig, 0, 0, w, h);
    return { pixels: sctx.getImageData(0, 0, w, h).data.buffer, w, h };
  };

  const runAI = () => {
    if (!origRef.current) return;
    clearTimeout(idleRef.current);
    const id = ++jobRef.current;
    const { pixels, w, h } = smallPixels();
    const worker = getWorker();
    setStatus({ state: cached[mode] ? "working" : "download", source: "ai", loaded: 0, total: 0 });
    heavy(true);
    listen(worker, id, "ai", setMaskFromAlpha);
    worker.postMessage({ type: "run", id, model: mode, pixels, width: w, height: h }, [pixels]);
  };

  // Un clic sobre la imagen con "Conservar" o "Quitar" (x, y en px de trabajo)
  const runSam = (x, y, keep) => {
    const orig = origRef.current;
    if (!orig) return;
    clearTimeout(idleRef.current);
    const id = ++jobRef.current;
    const { pixels, w, h } = smallPixels();
    const k = w / orig.width;
    const worker = getWorker();
    setStatus({ state: cached.sam ? "working" : "download", source: "sam", step: "embed", loaded: 0, total: 0 });
    heavy(true);
    listen(worker, id, "sam", (alpha, aw, ah) => applyObject(alpha, aw, ah, keep));
    worker.postMessage(
      { type: "sam", id, imageKey: imageKeyRef.current, pixels, width: w, height: h, points: [[x * k, y * k]], labels: [1] },
      [pixels]
    );
  };

  const runColor = useCallback(() => {
    const orig = origRef.current;
    if (!orig) return;
    if (!origDataRef.current) origDataRef.current = orig.getContext("2d").getImageData(0, 0, orig.width, orig.height);
    const alpha = colorMask(origDataRef.current.data, orig.width, orig.height, hexToRgb(chroma.color), chroma.tol, chroma.soft, chroma.edges);
    setMaskFromAlpha(alpha, orig.width, orig.height);
    setStatus({ state: "done" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chroma]);

  // En "Quitar color", recalcular al mover los controles (con pausa corta)
  const chromaLive = useRef(false);
  useEffect(() => {
    if (mode !== "color" || !chromaLive.current) return;
    const t = setTimeout(runColor, 150);
    return () => clearTimeout(t);
  }, [chroma, mode, runColor]);

  /* ---------- interacción sobre la imagen ---------- */
  const toImageXY = (e) => {
    const r = viewRef.current.getBoundingClientRect();
    const orig = origRef.current;
    return [((e.clientX - r.left) / r.width) * orig.width, ((e.clientY - r.top) / r.height) * orig.height];
  };
  const onPointerDown = (e) => {
    if (!origRef.current) return;
    if (clickTool) {
      if (status.state === "download" || status.state === "working") return;
      const [x, y] = toImageXY(e);
      runSam(x, y, clickTool === "keep");
      return;
    }
    if (!picking) return;
    const [x, y] = toImageXY(e);
    const [r, g, b] = origRef.current.getContext("2d").getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    setPicking(false);
    chromaLive.current = true;
    setChroma((c) => ({ ...c, color: hex }));
  };

  /* ---------- exportar ---------- */
  const renderFull = () => {
    const orig = origRef.current;
    const out = makeCanvas(orig.width, orig.height);
    composite(out, orig.width, orig.height);
    return out;
  };
  const download = () => {
    const out = renderFull();
    const mime = format === "webp" ? "image/webp" : "image/png";
    out.toBlob(
      (blob) => {
        if (!blob) return toast.error("No se pudo crear la imagen");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${image?.name || "imagen"}-sin-fondo.${format}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      },
      mime,
      0.95
    );
  };
  const copyImage = () => {
    const out = renderFull();
    out.toBlob(async (blob) => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast.success("Imagen copiada");
      } catch {
        toast.error("Tu navegador no permite copiar imágenes");
      }
    }, "image/png");
  };

  const reset = () => {
    jobRef.current++;
    workerRef.current?.terminate();
    workerRef.current = null;
    heavy(false);
    origRef.current = null;
    origDataRef.current = null;
    maskRef.current = null;
    setHasMask(false);
    setStatus({ state: "idle" });
    setImage(null);
    setPicking(false);
    setClickTool(null);
    undoRef.current = [];
    setUndoCount(0);
  };

  /* ---------- UI ---------- */
  const busy = status.state === "download" || status.state === "working";
  const seg = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme });
  const label = "font-mono text-[10px] uppercase tracking-widest opacity-60";
  const info = MODEL_INFO[mode];
  const pct = status.total ? Math.round((status.loaded / status.total) * 100) : 0;

  return (
    <div style={{ border: `2px solid ${theme}`, color: textTheme }} className="flex h-full w-full flex-col overflow-hidden rounded-xl">
      <div style={{ backgroundColor: theme }} className="relative flex h-14 shrink-0 items-center justify-center px-2">
        <button
          type="button"
          onClick={() => setBatch((b) => !b)}
          aria-pressed={batch}
          aria-label={batch ? "Volver a una imagen" : "Quitar el fondo a varias imágenes (lote)"}
          title={batch ? "Una imagen" : "Lote: varias imágenes y descarga en ZIP"}
          className="absolute left-2 rounded p-2 hover:opacity-80 active:scale-110"
        >
          {batch ? <IconPhoto size={24} /> : <IconStack2 size={24} />}
        </button>
        <div className="ft-title text-xl font-bold uppercase">{batch ? "Quitar fondo · lote" : "Quitar fondo"}</div>
        <div className="absolute right-2 flex items-center">
          {image && !batch && (
            <button type="button" onClick={reset} aria-label="Limpiar" title="Limpiar" className="rounded p-2 hover:opacity-80 active:scale-110">
              <BrushCleaningIcon color={textTheme} size={26} />
            </button>
          )}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
              title={expanded ? "Reducir" : "Ampliar: zoom a resolución completa para revisar bordes"}
              className="hidden rounded p-2 hover:opacity-80 active:scale-110 md:block"
            >
              {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
            </button>
          )}
        </div>
      </div>

      {batch && (
        <ImageBatch
          theme={theme}
          textTheme={textTheme}
          expanded={expanded}
          checker
          process={processBatch}
          zipName="sin_fondo"
          settingsKey={JSON.stringify(batchOpts)}
          hint="La IA corre en tu navegador: tus imágenes no salen de tu equipo"
          options={<BatchOptions value={batchOpts} onChange={setBatchOpts} status={batchStatus} theme={theme} textTheme={textTheme} />}
        />
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          loadFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {batch ? null : !image ? (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => (e.preventDefault(), setDragging(true))}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            loadFile(e.dataTransfer.files?.[0]);
          }}
          className="flex min-h-0 flex-1 p-3"
        >
          <EmptyState
            icon={ImageUp}
            active={dragging}
            title={dragging ? "¡Suéltala!" : "Suelta, pega o haz clic para buscar"}
            hint="La IA corre en tu navegador: tus imágenes no salen de tu equipo"
          />
        </button>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 max-md:overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(220px,40%)]">
          {/* Imagen + antes/después */}
          <div className="flex flex-col gap-2 md:min-h-0">
            {expanded ? (
              <ZoomView
                width={image.w}
                height={image.h}
                pan={!picking && !clickTool}
                textTheme={textTheme}
                className="min-h-0 flex-1"
                overlay={busy && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 font-mono text-xs" role="status" aria-live="polite">
                    <IconLoader2 className="animate-spin" size={28} />
                    {status.state === "download" ? (
                      <>
                        <span>Descargando modelo {status.total ? `${pct}% · ${fmtMB(status.loaded)} de ${fmtMB(status.total)}` : "…"}</span>
                        <span className="h-1 w-40 overflow-hidden rounded bg-white/20">
                          <span className="block h-full origin-left bg-white transition-transform" style={{ transform: `scaleX(${pct / 100})` }} />
                        </span>
                        <span className="opacity-60">Solo la primera vez</span>
                      </>
                    ) : (
                      <span>
                        {status.source === "sam"
                          ? status.step === "decode"
                            ? "Recortando el objeto…"
                            : "Analizando la imagen…"
                          : "Quitando el fondo…"}
                      </span>
                    )}
                  </div>
                )}
              >
                <div className="relative" style={{ ...CHECKER, width: image.w, height: image.h }}>
                <canvas
                  ref={viewRef}
                  onPointerDown={onPointerDown}
                  className={`block ${picking || clickTool ? "touch-none" : ""}`}
                  style={{
                    width: "100%",
                    height: "100%",
                    cursor: picking || clickTool ? "crosshair" : "default",
                  }}
                  aria-label="Vista previa"
                />
                {hasMask && compare < 100 && (
                  // Antes: la imagen original recortada a la izquierda
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={image.url}
                    alt=""
                    aria-hidden
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    style={{ clipPath: `inset(0 ${compare}% 0 0)` }}
                  />
                )}
                {hasMask && compare < 100 && (
                  <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_#000]" style={{ left: `${100 - compare}%` }} />
                )}
                </div>
              </ZoomView>
            ) : (
            <div className="flex h-72 w-full shrink-0 items-center justify-center md:h-auto md:min-h-0 md:flex-1 md:shrink" style={{ containerType: "size" }}>
              <div
                className="relative"
                style={{
                  backgroundImage: "conic-gradient(#3a3a3a 25%, #222 0 50%, #3a3a3a 0 75%, #222 0)",
                  backgroundSize: "16px 16px",
                }}
              >
                <canvas
                  ref={viewRef}
                  onPointerDown={onPointerDown}
                  className={`block ${picking || clickTool ? "touch-none" : ""}`}
                  style={{
                    maxWidth: "100cqw",
                    maxHeight: "100cqh",
                    cursor: picking || clickTool ? "crosshair" : "default",
                  }}
                  aria-label="Vista previa"
                />
                {hasMask && compare < 100 && (
                  // Antes: la imagen original recortada a la izquierda
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={image.url}
                    alt=""
                    aria-hidden
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    style={{ clipPath: `inset(0 ${compare}% 0 0)` }}
                  />
                )}
                {hasMask && compare < 100 && (
                  <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_#000]" style={{ left: `${100 - compare}%` }} />
                )}
                {busy && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 font-mono text-xs" role="status" aria-live="polite">
                    <IconLoader2 className="animate-spin" size={28} />
                    {status.state === "download" ? (
                      <>
                        <span>Descargando modelo {status.total ? `${pct}% · ${fmtMB(status.loaded)} de ${fmtMB(status.total)}` : "…"}</span>
                        <span className="h-1 w-40 overflow-hidden rounded bg-white/20">
                          <span className="block h-full origin-left bg-white transition-transform" style={{ transform: `scaleX(${pct / 100})` }} />
                        </span>
                        <span className="opacity-60">Solo la primera vez</span>
                      </>
                    ) : (
                      <span>
                        {status.source === "sam"
                          ? status.step === "decode"
                            ? "Recortando el objeto…"
                            : "Analizando la imagen…"
                          : "Quitando el fondo…"}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            )}
            {hasMask && (
              <label className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                <span className="opacity-60">Antes</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={100 - compare}
                  onChange={(e) => setCompare(100 - Number(e.target.value))}
                  aria-label="Comparar antes y después"
                  className="flex-1"
                  style={{ accentColor: textTheme }}
                />
                <span className="opacity-60">Después</span>
              </label>
            )}
            <div className="shrink-0 text-center font-mono text-[11px] opacity-50">
              {image.w}×{image.h} px
              {status.state === "done" && status.ms ? ` · ${(status.ms / 1000).toFixed(1)} s${status.device === "webgpu" ? " · GPU" : ""}` : ""}
            </div>
          </div>

          {/* Controles */}
          <div style={{ "--theme": textTheme }} className={`flex flex-col gap-3 px-0.5 py-0.5 md:min-h-0 md:overflow-y-auto md:pr-1.5 ${styles.scrollContainer}`}>
            <div className="flex flex-col gap-1">
              <span className={label}>Método</span>
              <div role="radiogroup" aria-label="Método" className="grid grid-cols-3 rounded-[3px] p-0.5" style={{ outline: `1px solid ${textTheme}40` }}>
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={mode === m.id}
                    disabled={busy}
                    title={m.hint}
                    onClick={() => {
                      setMode(m.id);
                      setPicking(false);
                    }}
                    style={seg(mode === m.id)}
                    className="rounded-[2px] px-1 py-1 font-mono text-[11px] font-bold disabled:opacity-50"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[10px] opacity-50">{MODES.find((m) => m.id === mode).hint}</span>
            </div>

            {mode === "color" ? (
              <div className="flex flex-col gap-2 font-mono text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={chroma.color}
                    onChange={(e) => {
                      chromaLive.current = true;
                      setChroma((c) => ({ ...c, color: e.target.value }));
                    }}
                    aria-label="Color a quitar"
                    className="h-8 w-10 shrink-0 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPicking((v) => !v);
                      setClickTool(null);
                    }}
                    aria-pressed={picking}
                    style={picking ? seg(true) : { outline: `1px solid ${textTheme}40` }}
                    className="flex flex-1 items-center justify-center gap-1 rounded-[3px] py-1.5 font-bold"
                  >
                    <IconColorPicker size={16} /> {picking ? "Haz clic en la imagen" : "Tomar de la imagen"}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={chroma.edges}
                    onChange={(e) => {
                      chromaLive.current = true;
                      setChroma((c) => ({ ...c, edges: e.target.checked }));
                    }}
                    style={{ accentColor: textTheme }}
                  />
                  Solo el fondo conectado a los bordes
                </label>
                <button
                  type="button"
                  onClick={() => {
                    chromaLive.current = true;
                    runColor();
                  }}
                  style={{ backgroundColor: textTheme, color: theme }}
                  className="flex h-10 items-center justify-center gap-2 rounded-[3px] text-sm font-bold hover:opacity-80"
                >
                  <IconSparkles size={18} /> Quitar este color
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {!cached[mode] && (
                  <p className="font-mono text-[11px] leading-relaxed opacity-70">
                    La primera vez se descarga el modelo <b>{info.name}</b> (~{info.size}). Queda guardado en tu navegador y no se vuelve a descargar.
                  </p>
                )}
                <button
                  type="button"
                  onClick={runAI}
                  disabled={busy}
                  style={{ backgroundColor: textTheme, color: theme }}
                  className="ft-grad flex h-11 items-center justify-center gap-2 rounded-[3px] text-sm font-bold hover:opacity-80 disabled:opacity-50"
                >
                  {busy ? <IconLoader2 className="animate-spin" size={18} /> : <IconSparkles size={18} />}
                  {busy ? "Procesando…" : cached[mode] ? "Quitar fondo" : `Descargar modelo y quitar fondo`}
                </button>
                {status.state === "error" && status.source !== "sam" && (
                  <p className="font-mono text-[11px] text-ft-danger">
                    {status.message?.slice(0, 160)}. Prueba con «IA personas» o «Quitar color».
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1">
              <span className={label}>Elegir con clics</span>
              <div className="flex items-center gap-1">
                {[
                  ["keep", "Conservar", IconCirclePlus],
                  ["drop", "Quitar", IconCircleMinus],
                ].map(([id, name, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={clickTool === id}
                    disabled={busy}
                    onClick={() => {
                      setClickTool((t) => (t === id ? null : id));
                      setPicking(false);
                    }}
                    style={clickTool === id ? { ...seg(true), border: `1px solid ${textTheme}` } : { border: `1px solid ${textTheme}40` }}
                    className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded-[3px] py-1.5 font-mono text-xs font-bold disabled:opacity-50"
                  >
                    <Icon size={16} /> {name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={undo}
                  disabled={!undoCount || busy}
                  aria-label="Deshacer"
                  title="Deshacer"
                  className="rounded-[3px] p-1.5 hover:bg-white/10 disabled:opacity-30"
                >
                  <IconArrowBackUp size={18} />
                </button>
              </div>
              <span className="font-mono text-[10px] leading-relaxed opacity-50">
                {clickTool === "keep"
                  ? "Haz clic sobre cada objeto que quieras conservar"
                  : clickTool === "drop"
                    ? "Haz clic sobre cada objeto que quieras quitar"
                    : "Marca objetos de la foto para conservarlos o quitarlos, solos o después de la IA"}
                {!cached.sam && ` · la primera vez se descarga ${MODEL_INFO.sam.name} (~${MODEL_INFO.sam.size})`}
              </span>
              {status.state === "error" && status.source === "sam" && (
                <p className="font-mono text-[11px] text-ft-danger">{status.message?.slice(0, 160)}</p>
              )}
            </div>

            {hasMask && (
              <>
                <div className="flex flex-col gap-1">
                  <span className={label}>Fondo nuevo</span>
                  <div role="radiogroup" aria-label="Fondo nuevo" className="grid grid-cols-2 gap-1">
                    {BACKGROUNDS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        role="radio"
                        aria-checked={bg.type === b.id}
                        disabled={b.id === "gradient" && !palette.length}
                        title={b.id === "gradient" && !palette.length ? "Guarda degradados en la herramienta Degradados" : undefined}
                        onClick={() => setBg((x) => ({ ...x, type: b.id }))}
                        style={bg.type === b.id ? seg(true) : { outline: `1px solid ${textTheme}40` }}
                        className="rounded-[3px] px-1 py-1 font-mono text-[11px] font-bold disabled:opacity-30"
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                  {bg.type === "color" && (
                    <input type="color" value={bg.color} onChange={(e) => setBg((x) => ({ ...x, color: e.target.value }))} aria-label="Color de fondo" className="h-8 w-full cursor-pointer" />
                  )}
                  {bg.type === "blur" && (
                    <label className="flex items-center gap-2 font-mono text-xs">
                      <span className="w-20 shrink-0 text-[10px] uppercase tracking-widest opacity-60">Intensidad</span>
                      <input type="range" min={2} max={40} value={bg.blur} onChange={(e) => setBg((x) => ({ ...x, blur: Number(e.target.value) }))} className="flex-1" style={{ accentColor: textTheme }} />
                    </label>
                  )}
                  {bg.type === "gradient" && (
                    <div className="flex flex-wrap gap-1">
                      {palette.map((g, i) => (
                        <button
                          key={i}
                          type="button"
                          aria-label={`Degradado ${i + 1}`}
                          onClick={() => setBg((x) => ({ ...x, gradient: i }))}
                          className="h-7 w-10 rounded-[3px]"
                          style={{
                            background: `linear-gradient(90deg, ${g.stops.map(([c, p]) => `#${c} ${p}%`).join(", ")})`,
                            outline: bg.gradient === i ? `2px solid ${textTheme}` : "1px solid #ffffff30",
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-auto flex flex-col gap-2 pt-2">
                  <span className={label}>Exportar</span>
                  <div className="flex gap-2">
                    <div role="radiogroup" aria-label="Formato" className="flex rounded-[3px] p-0.5" style={{ outline: `1px solid ${textTheme}40` }}>
                      {["png", "webp"].map((f) => (
                        <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => setFormat(f)} style={seg(format === f)} className="rounded-[2px] px-2 py-1 font-mono text-xs font-bold uppercase">
                          {f}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={copyImage}
                      style={{ border: `1px solid ${textTheme}` }}
                      className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded-[3px] font-mono text-xs font-bold hover:bg-white/10"
                    >
                      <IconCopy size={16} /> Copiar
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={download}
                    style={{ backgroundColor: textTheme, color: theme }}
                    className="ft-grad flex h-11 items-center justify-center gap-2 rounded-[3px] text-sm font-bold hover:opacity-80"
                  >
                    <IconDownload size={18} /> DESCARGAR
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
