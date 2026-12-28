"use client";
// Recortador de video 100 % en el navegador: recorta, comprime, cambia el
// encuadre (vertical, cuadrado…), la resolución y los fps, quita o extrae el
// audio y exporta a MP4, WEBM o GIF. Nada se sube a ningún servidor.
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  IconAdjustmentsHorizontal,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBracketsContain,
  IconCamera,
  IconChevronDown,
  IconDownload,
  IconLoader2,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerSkipBack,
  IconPlayerSkipForward,
  IconRepeat,
  IconTrash,
  IconUpload,
  IconVolume,
  IconVolumeOff,
  IconX,
  IconPlus,
} from "@tabler/icons-react";
import { Button } from "../ui/button";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";
import { loadVideo, saveVideo, clearVideo } from "./localVideo";
import { useIsMobile } from "@/hooks/useIsMobile";

const MIN_GAP = 0.5; // duración mínima del recorte (s)
const SPEEDS = [0.5, 1, 1.5, 2];
const FORMATS = [
  { id: "mp4", label: "MP4", hint: "compatible con todo" },
  { id: "webm", label: "WEBM", hint: "ligero para la web" },
  { id: "gif", label: "GIF", hint: "sin audio · clips cortos" },
  { id: "audio", label: "Solo audio", hint: "M4A" },
];
// Copiados de engine.js para no cargar Mediabunny hasta que haga falta
const FRAMES = [
  { id: "original", label: "Original" },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];
const QUALITIES = [
  { id: "original", label: "Original" },
  { id: "high", label: "Alta" },
  { id: "medium", label: "Media" },
  { id: "low", label: "Ligera" },
];
const RESOLUTIONS = [0, 1080, 720, 480];
const FPS = [0, 60, 30, 24];
const PREFS_KEY = "ft-trimmer-prefs";
const DEFAULT_PREFS = { format: "mp4", quality: "original", res: 0, frame: "original", fps: 0, mute: false, exact: false };
const heavy = (on) => window.dispatchEvent(new CustomEvent("ft:heavy-task", { detail: on }));
const loadEngine = () => import("./engine");

// 75.3 → "1:15.3"
const formatTime = (s, precise = true) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${precise ? sec.toFixed(1).padStart(4, "0") : String(Math.floor(sec)).padStart(2, "0")}`;
};

// "1:15.3" | "75.3" → 75.3
const parseTime = (str) => {
  const parts = String(str).trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
};

const fmtBytes = (n) =>
  !n ? "—" : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
const baseName = (name = "video") => name.replace(/\.[^.]+$/, "").replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, "_").slice(0, 60) || "video";

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function VideoTrimmer({ theme, textTheme, expanded: expandedProp = false, onToggleExpand }) {
  // La vista ampliada es solo de escritorio
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [file, setFile] = useState(null); // { blob, name }
  const [videoUrl, setVideoUrl] = useState(null);
  const [meta, setMeta] = useState(null); // datos del archivo (engine.probe)
  const [cutStart, setCutStart] = useState(0);
  const [cutEnd, setCutEnd] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [exporting, setExporting] = useState(null); // { pct } mientras exporta
  const [dragging, setDragging] = useState(null); // "start" | "end" | "playhead"
  const [fileOver, setFileOver] = useState(false);
  const [loop, setLoop] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [pos, setPos] = useState(0.5); // posición del encuadre recortado
  const [segments, setSegments] = useState([]); // tramos añadidos [{ id, start, end }]
  const [thumbs, setThumbs] = useState([]); // miniaturas de la línea de tiempo
  const [showSettings, setShowSettings] = useState(false);
  const [supported, setSupported] = useState(true);

  const videoRef = useRef(null);
  const timelineRef = useRef(null);
  const fileInputRef = useRef(null);
  const abortRef = useRef(null);
  const range = useRef({ start: 0, end: 0, loop: false });
  range.current = { start: cutStart, end: cutEnd, loop };

  // Preferencias de exportación (este navegador)
  useEffect(() => {
    setSupported("VideoEncoder" in window && "VideoDecoder" in window);
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      setPrefs((p) => ({ ...p, ...saved }));
    } catch {}
  }, []);
  const setPref = (k, v) =>
    setPrefs((p) => {
      const next = { ...p, [k]: v };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  // Video guardado en este navegador
  useEffect(() => {
    let alive = true;
    loadVideo()
      .then((saved) => alive && saved?.blob && setFile({ blob: saved.blob, name: saved.name }))
      .finally(() => alive && setIsLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  // URL local y lectura del archivo
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file.blob);
    setVideoUrl(url);
    setMeta(null);
    setSegments([]);
    setThumbs([]);
    let alive = true;
    loadEngine()
      .then(({ probe }) => probe(file.blob))
      .then((m) => {
        if (!alive) return;
        setMeta(m);
        if (!m.canDecode) toast.error(`Este navegador no puede procesar este video (códec ${m.codec ?? "desconocido"}). Puedes verlo, pero no exportarlo.`, { duration: 6000 });
      })
      .catch((err) => {
        console.error("Error leyendo el video:", err);
        if (alive) toast.error("No se pudo leer el formato de este video; puedes verlo, pero no exportarlo.");
      });
    return () => {
      alive = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Miniaturas para la línea de tiempo
  useEffect(() => {
    if (!meta?.canDecode || !file) return;
    const controller = new AbortController();
    loadEngine()
      .then(({ thumbnails }) => thumbnails(file.blob, meta, 16, 56, controller.signal))
      .then((list) => !controller.signal.aborted && setThumbs(list))
      .catch(() => {});
    return () => controller.abort();
  }, [meta, file]);

  // Eventos del video
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onMeta = () => {
      setDuration(video.duration);
      setCutStart(0);
      setCutEnd(video.duration);
    };
    const onTime = () => {
      setCurrentTime(video.currentTime);
      const { start, end, loop } = range.current;
      if (video.currentTime >= end) {
        if (loop && !video.paused) video.currentTime = start;
        else {
          video.pause();
          video.currentTime = end;
        }
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    if (video.readyState >= 1) onMeta();
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, [videoUrl]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, videoUrl]);
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed, videoUrl]);

  // Cancelar una exportación al desmontar
  useEffect(() => () => abortRef.current?.abort(), []);

  const seek = (t) => {
    if (videoRef.current) videoRef.current.currentTime = t;
    setCurrentTime(t);
  };

  const timeAt = useCallback(
    (clientX) => {
      const rect = timelineRef.current?.getBoundingClientRect();
      if (!rect || !duration) return 0;
      return (Math.max(0, Math.min(clientX - rect.left, rect.width)) / rect.width) * duration;
    },
    [duration]
  );

  const applyDrag = useCallback(
    (kind, t) => {
      const { start, end } = range.current;
      if (kind === "start") {
        const v = Math.min(Math.max(t, 0), end - MIN_GAP);
        setCutStart(v);
        seek(v);
      } else if (kind === "end") {
        const v = Math.max(Math.min(t, duration), start + MIN_GAP);
        setCutEnd(v);
        seek(v);
      } else {
        seek(Math.min(Math.max(t, start), end));
      }
    },
    [duration]
  );

  // Arrastre con puntero (ratón y táctil)
  useEffect(() => {
    if (!dragging) return;
    const move = (e) => applyDrag(dragging, timeAt(e.clientX));
    const up = () => setDragging(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragging, applyDrag, timeAt]);

  const startDrag = (kind) => (e) => {
    e.stopPropagation();
    e.preventDefault();
    videoRef.current?.pause();
    setDragging(kind);
    if (kind === "playhead") applyDrag(kind, timeAt(e.clientX));
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.paused) return v.pause();
    if (v.currentTime < cutStart || v.currentTime >= cutEnd - 0.05) v.currentTime = cutStart;
    v.play().catch(() => {});
  };

  const setIn = () => {
    const t = videoRef.current?.currentTime ?? currentTime;
    if (t > cutEnd - MIN_GAP) return toast.error("El inicio debe quedar antes del final");
    setCutStart(t);
    toast.success(`Inicio en ${formatTime(t)}`, { id: "in-out" });
  };
  const setOut = () => {
    const t = videoRef.current?.currentTime ?? currentTime;
    if (t < cutStart + MIN_GAP) return toast.error("El final debe quedar después del inicio");
    setCutEnd(t);
    toast.success(`Final en ${formatTime(t)}`, { id: "in-out" });
  };

  // Atajos de teclado (solo con la herramienta enfocada)
  const onKeyDown = (e) => {
    const tag = e.target.tagName;
    if (!videoUrl || ["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
    // Espacio / Enter sobre un botón ya lo activan: no duplicar
    if (tag === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
    const step = e.shiftKey ? 1 : 0.1;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") togglePlay();
    else if (k === "i") setIn();
    else if (k === "o") setOut();
    else if (k === "l") setLoop((v) => !v);
    else if (k === "m") setMuted((v) => !v);
    else if (k === "f") captureFrame();
    else if (k === "a") addSegment();
    else if (e.key === "ArrowLeft") seek(Math.max(cutStart, (videoRef.current?.currentTime ?? 0) - step));
    else if (e.key === "ArrowRight") seek(Math.min(cutEnd, (videoRef.current?.currentTime ?? 0) + step));
    else if (e.key === "Home") seek(cutStart);
    else if (e.key === "End") seek(cutEnd);
    else return;
    e.preventDefault();
  };

  const pickFile = async (f) => {
    if (!f) return;
    if (!f.type.startsWith("video/") && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name)) {
      return toast.error("Selecciona un archivo de video válido.");
    }
    setCurrentTime(0);
    setPos(0.5);
    setFile({ blob: f, name: f.name });
    if (fileInputRef.current) fileInputRef.current.value = "";
    try {
      await saveVideo(f, f.name);
    } catch {
      toast("No se pudo guardar el video en este navegador; se perderá al recargar.", { icon: "ℹ️" });
    }
  };

  const removeVideo = async () => {
    setConfirmDelete(false);
    abortRef.current?.abort();
    await clearVideo();
    setFile(null);
    setVideoUrl(null);
    setMeta(null);
    setCutStart(0);
    setCutEnd(0);
    setDuration(0);
    setCurrentTime(0);
    toast.success("Video quitado");
  };

  const settings = { ...prefs, pos, start: cutStart, end: cutEnd, segments };
  const [estimate, setEstimate] = useState(null);
  // Estimación del peso (carga el motor en segundo plano)
  useEffect(() => {
    if (!meta) return setEstimate(null);
    let alive = true;
    loadEngine().then(({ plan }) => alive && setEstimate(plan(meta, { ...prefs, pos, start: cutStart, end: cutEnd, segments })));
    return () => {
      alive = false;
    };
  }, [meta, prefs, pos, cutStart, cutEnd, segments]);

  // Tramos: la selección actual se añade a la lista; se exportan unidos
  const addSegment = () => {
    if (cutEnd - cutStart < MIN_GAP) return;
    if (segments.some((x) => cutStart < x.end - 0.01 && cutEnd > x.start + 0.01)) {
      return toast.error("Ese tramo se solapa con otro ya añadido");
    }
    const next = [...segments, { id: crypto.randomUUID(), start: cutStart, end: cutEnd }].sort((a, b) => a.start - b.start);
    setSegments(next);
    toast.success(`Tramo ${next.findIndex((x) => x.start === cutStart) + 1} añadido · elige el siguiente`, { id: "seg" });
    // Proponer el siguiente tramo justo después
    if (cutEnd < duration - MIN_GAP) {
      setCutStart(cutEnd);
      setCutEnd(duration);
      seek(cutEnd);
    }
  };
  const removeSegment = (id) => setSegments((list) => list.filter((x) => x.id !== id));
  const selectSegment = (x) => {
    setSegments((list) => list.filter((y) => y.id !== x.id));
    setCutStart(x.start);
    setCutEnd(x.end);
    seek(x.start);
    toast("Tramo en edición: ajústalo y vuelve a añadirlo", { icon: "✂️", id: "seg" });
  };
  const segTotal = segments.reduce((n, x) => n + x.end - x.start, 0);

  const exportVideo = async () => {
    if (!meta || exporting) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting({ pct: 0 });
    heavy(true);
    videoRef.current?.pause();
    const t0 = performance.now();
    try {
      const { exportClip } = await loadEngine();
      const { blob, ext } = await exportClip(file.blob, meta, settings, {
        signal: controller.signal,
        onProgress: (pct) => setExporting({ pct }),
      });
      const name = `${baseName(file.name)}_${prefs.format === "audio" ? "audio" : "recorte"}.${ext}`;
      download(blob, name);
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      toast.success(`¡Listo! ${fmtBytes(blob.size)} en ${secs} s`, { id: "export", duration: 4000 });
    } catch (err) {
      if (controller.signal.aborted || err?.name === "ConversionCanceledError") toast("Exportación cancelada", { icon: "✋" });
      else {
        console.error("Error exportando el video:", err);
        toast.error(err?.message || "No se pudo exportar el video");
      }
    } finally {
      heavy(false);
      abortRef.current = null;
      setExporting(null);
    }
  };

  // Fotograma actual como PNG (con el encuadre elegido)
  const captureFrame = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    let crop = null;
    if (meta) crop = (await loadEngine()).cropFor({ width: v.videoWidth, height: v.videoHeight }, prefs.frame, pos);
    const c = crop ?? { left: 0, top: 0, width: v.videoWidth, height: v.videoHeight };
    const canvas = document.createElement("canvas");
    canvas.width = c.width;
    canvas.height = c.height;
    canvas.getContext("2d").drawImage(v, c.left, c.top, c.width, c.height, 0, 0, c.width, c.height);
    canvas.toBlob((b) => {
      if (!b) return toast.error("No se pudo capturar el fotograma");
      download(b, `${baseName(file?.name)}_${formatTime(v.currentTime).replace(/[:.]/g, "-")}.png`);
      toast.success("Fotograma guardado", { id: "frame" });
    }, "image/png");
  };

  const pct = (t) => (duration ? (t / duration) * 100 : 0);
  const startPercent = pct(cutStart);
  const endPercent = pct(cutEnd);
  const progressPercent = pct(currentTime);
  const clipLength = Math.max(cutEnd - cutStart, 0);
  const ctrl = { backgroundColor: theme, color: textTheme, border: `1px solid ${textTheme}40` };
  const toggleStyle = (on) => (on ? { backgroundColor: textTheme, color: theme, border: `1px solid ${textTheme}` } : ctrl);
  const vertical = meta ? meta.width < meta.height : false;
  const isVideoOut = prefs.format === "mp4" || prefs.format === "webm";
  const canRun = supported && meta?.canDecode && (segments.length > 0 || clipLength >= MIN_GAP) && !(prefs.format === "audio" && !meta?.hasAudio);
  const ratio = FRAMES.find((f) => f.id === prefs.frame)?.ratio;

  /* ---------- Ajustes de exportación ---------- */
  const settingsPanel = (
    <div className="flex flex-col gap-3">
      <Seg label="Formato" value={prefs.format} onChange={(v) => setPref("format", v)} options={FORMATS.map((f) => [f.id, f.label, f.hint])} textTheme={textTheme} theme={theme} />
      {prefs.format !== "audio" && (
        <>
          <Seg label="Encuadre" value={prefs.frame} onChange={(v) => setPref("frame", v)} options={FRAMES.map((f) => [f.id, f.label])} textTheme={textTheme} theme={theme} />
          {ratio && (
            <label className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-wider">
              <span className="flex justify-between">
                Posición del encuadre <span className="opacity-60 normal-case">arrastra sobre el video</span>
              </span>
              <input type="range" min={0} max={1} step={0.01} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Posición del encuadre" className="w-full" style={{ accentColor: textTheme }} />
            </label>
          )}
        </>
      )}
      {isVideoOut && (
        <>
          <Seg label="Calidad" value={prefs.quality} onChange={(v) => setPref("quality", v)} options={QUALITIES.map((q) => [q.id, q.label])} textTheme={textTheme} theme={theme} />
          <Seg
            label="Resolución"
            value={String(prefs.res)}
            onChange={(v) => setPref("res", Number(v))}
            options={RESOLUTIONS.map((r) => [String(r), r ? `${r}p` : "Original"])}
            textTheme={textTheme}
            theme={theme}
          />
          <Seg label="Fotogramas" value={String(prefs.fps)} onChange={(v) => setPref("fps", Number(v))} options={FPS.map((f) => [String(f), f ? `${f} fps` : "Original"])} textTheme={textTheme} theme={theme} />
          <div className="flex flex-wrap gap-2">
            <Check on={prefs.mute} onChange={(v) => setPref("mute", v)} label="Quitar el audio" textTheme={textTheme} theme={theme} />
            <Check on={prefs.exact} onChange={(v) => setPref("exact", v)} label="Corte exacto" title="Recomprime el inicio si no cae en un fotograma clave. Desactivado es más rápido y no pierde calidad (en MP4 el inicio se respeta igual en casi todos los reproductores)" textTheme={textTheme} theme={theme} />
          </div>
        </>
      )}
      {prefs.format === "gif" && <p className="font-mono text-[10px] opacity-60">GIF: máximo 480 px y 12 fps, sin audio. Ideal para clips de pocos segundos.</p>}
      {prefs.format === "audio" && <p className="font-mono text-[10px] opacity-60">{meta && !meta.hasAudio ? "Este video no tiene audio." : "Extrae el audio del tramo elegido (M4A / AAC)."}</p>}
      {meta && (
        <p className="font-mono text-[10px] leading-relaxed opacity-50">
          Origen: {meta.width}×{meta.height}
          {meta.fps ? ` · ${Math.round(meta.fps)} fps` : ""} · {meta.codec ?? "?"}
          {meta.hasAudio ? ` + ${meta.audioCodec}` : " · sin audio"} · {fmtBytes(meta.size)}
          {estimate?.w && prefs.format !== "audio" ? ` → salida ${estimate.w}×${estimate.h}` : ""}
          {isVideoOut && estimate && !estimate.transcode ? " · sin recomprimir" : ""}
        </p>
      )}
    </div>
  );

  const exportBar = (
    <div style={{ backgroundColor: theme }} className="flex flex-col gap-2 rounded-[6px] p-2">
      {exporting ? (
        <div className="flex items-center gap-3">
          <IconLoader2 size={18} className="shrink-0 animate-spin" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full origin-left rounded-full transition-transform duration-200" style={{ backgroundColor: textTheme, transform: `scaleX(${exporting.pct})` }} />
          </div>
          <span className="w-10 text-right font-mono text-xs font-bold tabular-nums">{Math.round(exporting.pct * 100)}%</span>
          <button type="button" onClick={() => abortRef.current?.abort()} style={ctrl} className="flex items-center gap-1 rounded-[4px] px-2 py-1.5 font-mono text-[11px] font-bold" aria-label="Cancelar la exportación">
            <IconX size={14} /> Cancelar
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!expanded && (
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              aria-expanded={showSettings}
              style={toggleStyle(showSettings)}
              className="flex items-center gap-1.5 rounded-[4px] px-2.5 py-2 font-mono text-[11px] font-bold"
            >
              <IconAdjustmentsHorizontal size={16} /> Ajustes
              <IconChevronDown size={14} className={cn("transition-transform", showSettings && "rotate-180")} />
            </button>
          )}
          <span className="font-mono text-[11px] opacity-80" title="Peso aproximado del archivo final">
            {FORMATS.find((f) => f.id === prefs.format)?.label} · ≈ {estimate ? fmtBytes(estimate.est) : "—"}
          </span>
          <Button style={{ backgroundColor: textTheme, color: theme }} onClick={exportVideo} disabled={!canRun} className="ft-grad ml-auto h-10 px-4 font-bold transition-transform active:scale-95">
            <IconDownload size={18} />
            {segments.length > 1 ? `Exportar ${segments.length} tramos` : "Exportar"}
          </Button>
        </div>
      )}
      {!supported && <p className="font-mono text-[10px] text-ft-warn">Este navegador no permite exportar video. Usa Chrome, Edge, Opera o Safari 16.4 o posterior.</p>}
    </div>
  );

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90`, color: textTheme }}
      className="flex h-full w-full flex-col overflow-hidden rounded-xl outline-none"
    >
      <div style={{ backgroundColor: theme }} className="relative flex h-14 w-full shrink-0 items-center justify-center px-4">
        {file && (
          <span className="absolute left-3 hidden max-w-[22%] truncate font-mono text-[10px] opacity-60 lg:block" title={file.name}>
            {file.name}
          </span>
        )}
        <div className="ft-title text-xl font-bold uppercase">Recortar video</div>
        <div className="absolute right-2 flex items-center">
          {videoUrl && (
            <button type="button" onClick={() => setConfirmDelete(true)} title="Quitar video" aria-label="Quitar video" className="rounded-[3px] p-2 transition-transform duration-200 hover:scale-110">
              <IconTrash size={22} />
            </button>
          )}
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
              title={expanded ? "Reducir" : "Ampliar: más espacio y más opciones"}
              className="hidden rounded p-2 hover:opacity-80 active:scale-110 md:block"
            >
              {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center p-10">
          <IconLoader2 className="animate-spin" size={28} />
        </div>
      ) : !videoUrl ? (
        /* ---------- Elegir archivo ---------- */
        <div className="flex flex-1 items-center justify-center p-4">
          <input ref={fileInputRef} type="file" accept="video/*,.mkv" onChange={(e) => pickFile(e.target.files?.[0])} className="hidden" id="video-upload" />
          <label
            htmlFor="video-upload"
            onDragOver={(e) => {
              e.preventDefault();
              setFileOver(true);
            }}
            onDragLeave={() => setFileOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setFileOver(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
            style={{ borderColor: fileOver ? textTheme : `${textTheme}60` }}
            className={cn(
              "ft-drop flex min-h-48 w-full max-w-xl cursor-pointer flex-col items-center justify-center gap-3 rounded-[8px] border-2 border-dashed p-6 text-center transition-transform duration-200",
              fileOver && "scale-[1.02]"
            )}
          >
            <IconUpload size={32} />
            <span className="font-semibold">{fileOver ? "¡Suéltalo!" : "Arrastra un video o haz clic para abrirlo"}</span>
            <span className="font-mono text-[11px] opacity-60">Recorta, comprime, pásalo a vertical y exporta a MP4 · WEBM · GIF · audio</span>
            <span className="font-mono text-[10px] opacity-40">Se procesa en tu navegador: el video no se sube a ningún servidor</span>
          </label>
        </div>
      ) : (
        /* ---------- Editor ---------- */
        <div className={cn("min-h-0 flex-1 gap-3 p-3", expanded ? "flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_320px]" : "flex flex-col")}>
          <div className={cn("flex min-h-0 flex-1 flex-col gap-2", vertical && !expanded && "lg:flex-row lg:gap-3")}>
            <VideoStage
              videoRef={videoRef}
              src={videoUrl}
              meta={meta}
              ratio={ratio}
              pos={pos}
              setPos={setPos}
              onClick={togglePlay}
              className={cn(vertical && !expanded && "lg:h-full lg:w-[38%] lg:flex-none")}
            />

            <div className={cn("flex min-h-0 shrink-0 flex-col gap-2 overflow-y-auto overscroll-contain", expanded ? "" : "max-h-[70%]", vertical && !expanded && "lg:max-h-none lg:flex-1")}>
              {/* Controles */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={() => seek(cutStart)} title="Ir al inicio (Inicio)" aria-label="Ir al inicio del recorte" style={ctrl} className="rounded-[6px] p-2 transition-transform active:scale-95">
                  <IconPlayerSkipBack size={18} />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  title="Reproducir / pausar (Espacio)"
                  aria-label={isPlaying ? "Pausar" : "Reproducir"}
                  style={{ backgroundColor: textTheme, color: theme }}
                  className="rounded-[6px] px-5 py-2 transition-transform active:scale-95"
                >
                  {isPlaying ? <IconPlayerPauseFilled size={20} /> : <IconPlayerPlayFilled size={20} />}
                </button>
                <button type="button" onClick={() => seek(cutEnd)} title="Ir al final (Fin)" aria-label="Ir al final del recorte" style={ctrl} className="rounded-[6px] p-2 transition-transform active:scale-95">
                  <IconPlayerSkipForward size={18} />
                </button>
                <span className="mx-1 h-6 w-px bg-white/15" />
                <button type="button" onClick={() => setLoop((v) => !v)} title="Repetir el tramo (L)" aria-label="Repetir el tramo" aria-pressed={loop} style={toggleStyle(loop)} className="rounded-[6px] p-2 transition-transform active:scale-95">
                  <IconRepeat size={18} />
                </button>
                <button type="button" onClick={() => setMuted((v) => !v)} title="Silenciar la vista previa (M)" aria-label="Silenciar la vista previa" aria-pressed={muted} style={toggleStyle(muted)} className="rounded-[6px] p-2 transition-transform active:scale-95">
                  {muted ? <IconVolumeOff size={18} /> : <IconVolume size={18} />}
                </button>
                <button
                  type="button"
                  onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])}
                  title="Velocidad de la vista previa"
                  aria-label="Velocidad de la vista previa"
                  style={ctrl}
                  className="min-w-[52px] rounded-[6px] px-2 py-2 font-mono text-xs font-bold transition-transform active:scale-95"
                >
                  {speed}×
                </button>
                <button type="button" onClick={captureFrame} title="Guardar el fotograma actual como PNG (F)" aria-label="Guardar el fotograma actual como PNG" style={ctrl} className="rounded-[6px] p-2 transition-transform active:scale-95">
                  <IconCamera size={18} />
                </button>
              </div>

              {/* Línea de tiempo */}
              <div className="flex justify-between font-mono text-xs font-bold tabular-nums">
                <span>{formatTime(cutStart)}</span>
                <span style={{ color: textTheme }} className="opacity-80">
                  {formatTime(currentTime)}
                </span>
                <span>{formatTime(cutEnd)}</span>
              </div>
              <div
                ref={timelineRef}
                onPointerDown={startDrag("playhead")}
                style={{ border: `1px solid ${textTheme}70` }}
                className={cn("relative shrink-0 cursor-pointer touch-none select-none rounded-[6px]", expanded ? "h-16" : "h-10")}
              >
                <div className="absolute inset-0 rounded-[6px] bg-white/5" />
                {/* miniaturas */}
                {thumbs.length > 0 && (
                  <div className="pointer-events-none absolute inset-0 flex overflow-hidden rounded-[6px] opacity-70" aria-hidden>
                    {thumbs.map((src, i) => (
                      <div key={i} className="h-full flex-1 bg-cover bg-center" style={src ? { backgroundImage: `url(${src})` } : undefined} />
                    ))}
                  </div>
                )}
                {/* tramos ya añadidos */}
                {segments.map((x, i) => (
                  <div
                    key={x.id}
                    className="pointer-events-none absolute bottom-0 z-[5] flex h-3 items-center justify-center rounded-t-[3px] font-mono text-[9px] font-bold"
                    style={{ left: `${pct(x.start)}%`, width: `${pct(x.end) - pct(x.start)}%`, backgroundColor: textTheme, color: theme }}
                  >
                    {i + 1}
                  </div>
                ))}
                {/* zonas descartadas */}
                <div className="absolute inset-y-0 left-0 rounded-l-[6px] bg-black/60" style={{ width: `${startPercent}%` }} />
                <div className="absolute inset-y-0 right-0 rounded-r-[6px] bg-black/60" style={{ width: `${100 - endPercent}%` }} />
                {/* tramo elegido */}
                <div className="absolute inset-y-0" style={{ left: `${startPercent}%`, right: `${100 - endPercent}%`, backgroundColor: `${textTheme}30`, borderTop: `2px solid ${textTheme}`, borderBottom: `2px solid ${textTheme}` }} />
                {/* cabezal */}
                <div className="pointer-events-none absolute inset-y-0 z-20 w-0.5" style={{ left: `${progressPercent}%`, backgroundColor: "#fff" }}>
                  <div className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-white" />
                </div>
                {[
                  ["start", startPercent, "Inicio del recorte"],
                  ["end", endPercent, "Final del recorte"],
                ].map(([kind, p, label]) => (
                  <div
                    key={kind}
                    role="slider"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={Math.round(duration)}
                    aria-valuenow={Math.round(kind === "start" ? cutStart : cutEnd)}
                    onPointerDown={startDrag(kind)}
                    className={cn(
                      "absolute inset-y-0 z-10 flex w-4 cursor-ew-resize items-center justify-center transition-transform duration-150 hover:scale-x-125",
                      kind === "start" ? "rounded-l-[6px]" : "rounded-r-[6px]",
                      dragging === kind && "scale-x-125"
                    )}
                    style={{ left: kind === "start" ? `calc(${p}% - 16px)` : `${p}%`, backgroundColor: textTheme }}
                  >
                    <div className="h-5 w-0.5 rounded bg-black/70" />
                  </div>
                ))}
              </div>

              {/* Ajuste fino */}
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                <TimeField label="Inicio" value={cutStart} onCommit={(t) => (t <= cutEnd - MIN_GAP && t >= 0 ? (setCutStart(t), seek(t)) : toast.error("Inicio fuera de rango"))} textTheme={textTheme} />
                <TimeField label="Final" value={cutEnd} onCommit={(t) => (t >= cutStart + MIN_GAP && t <= duration ? (setCutEnd(t), seek(t)) : toast.error("Final fuera de rango"))} textTheme={textTheme} />
                <div className="col-span-2 flex items-end gap-2 md:col-span-1">
                  <button type="button" onClick={setIn} title="Marcar inicio en la posición actual (I)" style={ctrl} className="flex-1 rounded-[4px] py-2 font-mono text-[11px] font-bold transition-transform hover:-translate-y-0.5">
                    [ I
                  </button>
                  <button type="button" onClick={setOut} title="Marcar final en la posición actual (O)" style={ctrl} className="flex-1 rounded-[4px] py-2 font-mono text-[11px] font-bold transition-transform hover:-translate-y-0.5">
                    O ]
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCutStart(0);
                      setCutEnd(duration);
                    }}
                    title="Usar el video completo"
                    aria-label="Usar el video completo"
                    style={ctrl}
                    className="rounded-[4px] px-2 py-2 transition-transform hover:-translate-y-0.5"
                  >
                    <IconBracketsContain size={16} />
                  </button>
                </div>
              </div>

              {/* Tramos */}
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={addSegment}
                  title="Guardar la selección como tramo y elegir otro: se exportan todos unidos (A)"
                  style={toggleStyle(segments.length > 0)}
                  className="flex items-center gap-1 rounded-[4px] px-2.5 py-1.5 font-bold transition-transform active:scale-95"
                >
                  <IconPlus size={14} /> Añadir tramo
                </button>
                {segments.map((x, i) => (
                  <span key={x.id} style={{ border: `1px solid ${textTheme}50` }} className="flex items-center rounded-[4px]">
                    <button type="button" onClick={() => selectSegment(x)} title="Editar este tramo" className="px-2 py-1 tabular-nums hover:bg-white/10">
                      <b>{i + 1}</b> · {formatTime(x.start)}–{formatTime(x.end)}
                    </button>
                    <button type="button" onClick={() => removeSegment(x.id)} aria-label={`Quitar el tramo ${i + 1}`} className="px-1.5 py-1 opacity-60 hover:bg-white/10 hover:opacity-100">
                      <IconX size={12} />
                    </button>
                  </span>
                ))}
                {segments.length > 0 && (
                  <span className="opacity-70">
                    Total <b className="tabular-nums">{formatTime(segTotal)}</b>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between font-mono text-xs">
                <span>
                  {segments.length ? "Selección" : "Duración del recorte"}: <b className="tabular-nums">{formatTime(clipLength)}</b>
                  <span className="opacity-50"> / {formatTime(duration)}</span>
                </span>
                {prefs.format === "gif" && (segments.length ? segTotal : clipLength) > 15 && <span className="text-ft-warn">⚠ GIF largo: pesará mucho</span>}
              </div>

              {!expanded && showSettings && <div className="rounded-[6px] border border-white/10 p-2.5">{settingsPanel}</div>}
              <p className="hidden text-center font-mono text-[10px] opacity-40 md:block">
                Espacio reproducir · I / O marcar · A añadir tramo · ← → mover 0.1 s (Shift: 1 s) · L repetir · M silenciar · F fotograma
              </p>
            </div>
          </div>
          {/* En compacto la barra de exportar queda fija abajo */}
          {!expanded && <div className="shrink-0">{exportBar}</div>}

          {expanded && (
            <div className="hidden min-h-0 flex-col gap-3 md:flex">
              <div className="ft-title text-sm font-bold uppercase">Exportar</div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">{settingsPanel}</div>
              {exportBar}
            </div>
          )}
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Quitar el video?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Se quitará de este navegador. Tu archivo original no se toca y podrás abrir otro después.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-transparent" style={{ color: textTheme, border: `1px solid ${textTheme}60` }}>
              Cancelar
            </AlertDialogCancel>
            <Button variant="destructive" className="h-10 font-bold" onClick={removeVideo}>
              Quitar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* Video ajustado a su caja; con un encuadre elegido, oscurece lo que se
   recorta y permite mover la ventana arrastrando. */
function VideoStage({ videoRef, src, meta, ratio, pos, setPos, onClick, className }) {
  const boxRef = useRef(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = useMemo(() => {
    if (!meta?.width || !box.w || !box.h) return null;
    const s = Math.min(box.w / meta.width, box.h / meta.height);
    return { w: meta.width * s, h: meta.height * s };
  }, [meta, box]);

  // Ventana del encuadre en % del video mostrado
  const win = useMemo(() => {
    if (!ratio || !meta?.width) return null;
    const r = meta.width / meta.height;
    if (Math.abs(r - ratio) < 0.01) return null;
    return r > ratio ? { horiz: true, size: ratio / r } : { horiz: false, size: r / ratio };
  }, [ratio, meta]);

  const drag = useRef(null);
  const onPointerDown = (e) => {
    if (!win) return;
    e.preventDefault();
    drag.current = { x: e.clientX, y: e.clientY, pos, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || !win || !fit) return;
    const delta = win.horiz ? (e.clientX - d.x) / fit.w : (e.clientY - d.y) / fit.h;
    if (Math.abs(delta) > 0.005) d.moved = true;
    const free = 1 - win.size;
    setPos(Math.min(1, Math.max(0, d.pos + delta / free)));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) onClick();
  };

  const offset = win ? (1 - win.size) * pos * 100 : 0;
  const shade = "rgba(0,0,0,0.62)";

  return (
    <div ref={boxRef} className={cn("relative flex min-h-[120px] flex-1 items-center justify-center overflow-hidden rounded-[6px] bg-black/60", className)}>
      <div className="relative" style={fit ? { width: fit.w, height: fit.h } : { width: "100%", height: "100%" }}>
        <video ref={videoRef} src={src} preload="metadata" playsInline onClick={win ? undefined : onClick} className="h-full w-full cursor-pointer rounded object-contain" />
        {win && fit && (
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (drag.current = null)}
            className={cn("absolute inset-0 touch-none", win.horiz ? "cursor-ew-resize" : "cursor-ns-resize")}
            title="Arrastra para mover el encuadre · clic para reproducir"
          >
            {win.horiz ? (
              <>
                <div className="absolute inset-y-0 left-0" style={{ width: `${offset}%`, background: shade }} />
                <div className="absolute inset-y-0 right-0" style={{ width: `${100 - offset - win.size * 100}%`, background: shade }} />
                <div className="absolute inset-y-0" style={{ left: `${offset}%`, width: `${win.size * 100}%`, boxShadow: "inset 0 0 0 2px var(--ft-text)" }} />
              </>
            ) : (
              <>
                <div className="absolute inset-x-0 top-0" style={{ height: `${offset}%`, background: shade }} />
                <div className="absolute inset-x-0 bottom-0" style={{ height: `${100 - offset - win.size * 100}%`, background: shade }} />
                <div className="absolute inset-x-0" style={{ top: `${offset}%`, height: `${win.size * 100}%`, boxShadow: "inset 0 0 0 2px var(--ft-text)" }} />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Grupo de opciones tipo "chips"
function Seg({ label, value, onChange, options, textTheme, theme }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-mono text-[10px] uppercase tracking-wider opacity-90">{label}</span>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map(([id, text, hint]) => {
          const on = id === value;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              title={hint}
              onClick={() => onChange(id)}
              style={on ? { backgroundColor: textTheme, color: theme, border: `1px solid ${textTheme}` } : { color: textTheme, border: `1px solid ${textTheme}40`, backgroundColor: theme }}
              className="rounded-[4px] px-2.5 py-1.5 font-mono text-[11px] font-bold transition-transform active:scale-95"
            >
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Check({ on, onChange, label, title, textTheme, theme }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={title}
      onClick={() => onChange(!on)}
      style={on ? { backgroundColor: textTheme, color: theme, border: `1px solid ${textTheme}` } : { color: textTheme, border: `1px solid ${textTheme}40`, backgroundColor: theme }}
      className="flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 font-mono text-[11px] font-bold transition-transform active:scale-95"
    >
      <span className="inline-block h-2.5 w-2.5 rounded-[2px] border" style={{ borderColor: "currentColor", backgroundColor: on ? "currentColor" : "transparent" }} />
      {label}
    </button>
  );
}

// Campo de tiempo editable (m:ss.s); se aplica al salir o con Enter
function TimeField({ label, value, onCommit, textTheme }) {
  const [text, setText] = useState(formatTime(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(formatTime(value));
  }, [value, focused]);
  const commit = () => {
    setFocused(false);
    const t = parseTime(text);
    if (t == null) return setText(formatTime(value));
    if (Math.abs(t - value) > 0.01) onCommit(t);
  };
  return (
    <label className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-wider opacity-90">
      {label}
      <input
        value={text}
        onFocus={() => setFocused(true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        style={{ color: textTheme, border: `1px solid ${textTheme}50` }}
        className="h-9 rounded-[4px] bg-black/50 px-2 text-sm tabular-nums outline-none focus:shadow-[0_0_12px_-4px_var(--ft-text)]"
      />
    </label>
  );
}
