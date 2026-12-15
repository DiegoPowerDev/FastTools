"use client";
// Optimiza un gameplay antes de subirlo como fondo: recorta un tramo, baja la
// resolución y la tasa de bits, y quita el audio (el fondo va siempre en
// silencio). Se hace en el navegador con <canvas> + MediaRecorder: nada se
// sube hasta que el usuario confirma.
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export const MAX_UPLOAD = 50 * 1024 * 1024;

const MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.640028",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];
const pickMime = () =>
  typeof MediaRecorder === "undefined"
    ? null
    : MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;

const HEIGHTS = [
  { value: 0, label: "Original" },
  { value: 1080, label: "1080p" },
  { value: 720, label: "720p" },
  { value: 480, label: "480p" },
];
// Mbps a 1080p; se escala según los píxeles de salida
const QUALITY = [
  { value: 8, label: "Alta" },
  { value: 4, label: "Media" },
  { value: 2, label: "Ligera" },
];

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function VideoOptimizer({ file, onCancel, onDone, theme, textTheme }) {
  const videoRef = useRef(null);
  const abortRef = useRef(false);
  const [meta, setMeta] = useState(null); // { w, h, duration }
  const [height, setHeight] = useState(1080);
  const [quality, setQuality] = useState(4);
  const [fps, setFps] = useState(30);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(30);
  const [progress, setProgress] = useState(null); // 0..1 mientras codifica
  const [result, setResult] = useState(null); // File
  const src = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const mime = useMemo(pickMime, []);

  useEffect(() => () => src && URL.revokeObjectURL(src), [src]);
  useEffect(() => {
    setMeta(null);
    setResult(null);
    setProgress(null);
    setStart(0);
  }, [file]);

  const out = useMemo(() => {
    if (!meta) return null;
    const scale = height && meta.h > height ? height / meta.h : 1;
    const w = Math.round((meta.w * scale) / 2) * 2;
    const h = Math.round((meta.h * scale) / 2) * 2;
    const bps = Math.round(quality * 1e6 * Math.max(0.25, (w * h) / (1920 * 1080)) * (fps / 30) ** 0.5);
    const dur = Math.max(1, Math.min(length, meta.duration - start));
    return { w, h, bps, dur, est: (bps * dur) / 8 };
  }, [meta, height, quality, fps, length, start]);

  const onMeta = (e) => {
    const v = e.currentTarget;
    const apply = (duration) => {
      setMeta({ w: v.videoWidth, h: v.videoHeight, duration });
      setLength(Math.max(1, Math.min(30, Math.floor(duration) || 30)));
    };
    if (Number.isFinite(v.duration) && v.duration > 0) return apply(v.duration);
    // WebM grabados en el navegador no traen duración: buscar el final la revela
    const onTime = () => {
      if (!Number.isFinite(v.duration)) return;
      v.removeEventListener("timeupdate", onTime);
      const duration = v.duration;
      v.currentTime = 0;
      apply(duration);
    };
    v.addEventListener("timeupdate", onTime);
    v.currentTime = 1e7;
  };

  const encode = async () => {
    const v = videoRef.current;
    if (!v || !out || !mime) return;
    abortRef.current = false;
    setResult(null);
    setProgress(0);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = out.w;
      canvas.height = out.h;
      const ctx = canvas.getContext("2d", { alpha: false });
      const stream = canvas.captureStream(fps);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: out.bps });
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const stopped = new Promise((r) => (rec.onstop = r));

      v.pause();
      v.muted = true;
      v.loop = false;
      v.currentTime = start;
      await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
      const end = start + out.dur;

      const draw = () => {
        if (abortRef.current || v.currentTime >= end || v.ended) {
          v.pause();
          if (rec.state !== "inactive") rec.stop();
          return;
        }
        ctx.drawImage(v, 0, 0, out.w, out.h);
        setProgress(Math.min(1, (v.currentTime - start) / out.dur));
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw);
        else requestAnimationFrame(draw);
      };
      rec.start(1000);
      await v.play();
      draw();
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      if (abortRef.current) {
        setProgress(null);
        return;
      }
      const type = mime.split(";")[0];
      const ext = type === "video/mp4" ? "mp4" : "webm";
      const blob = new Blob(chunks, { type });
      const name = `${file.name.replace(/\.[^.]+$/, "")}-optimizado.${ext}`;
      setResult(new File([blob], name, { type }));
      setProgress(null);
    } catch (err) {
      console.error(err);
      setProgress(null);
      toast.error("No se pudo optimizar el video en este navegador");
    }
  };

  const cancel = () => {
    abortRef.current = true;
    onCancel();
  };

  const chip = (active) =>
    active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };
  const busy = progress !== null;
  const maxStart = meta ? Math.max(0, meta.duration - 1) : 0;

  // Sin archivo no hay nada que mostrar (evita leer datos del anterior)
  if (!file) return null;

  return (
    <Dialog open={!!file} onOpenChange={(v) => !v && !busy && cancel()}>
      <DialogContent
        style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
        className="w-[95vw] max-w-xl max-h-[92dvh] overflow-y-auto gap-3"
      >
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          Optimizar video de fondo
        </DialogTitle>
        <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
          {file?.name} · {file ? mb(file.size) : ""}
          {meta ? ` · ${meta.w}×${meta.h} · ${fmtT(meta.duration)}` : ""}
        </DialogDescription>

        {src && (
          <video
            ref={videoRef}
            src={src}
            preload="metadata"
            muted
            playsInline
            controls={!busy}
            onLoadedMetadata={onMeta}
            className="max-h-56 w-full rounded-[4px] bg-black object-contain"
          />
        )}

        {!mime && (
          <p className="rounded-[4px] border border-amber-400/60 bg-amber-950/40 p-2 font-mono text-xs text-amber-200">
            Este navegador no puede recodificar video. Prueba con Chrome, Edge o Firefox.
          </p>
        )}

        {meta && (
          <div className={`flex flex-col gap-2 font-mono text-xs ${busy ? "pointer-events-none opacity-50" : ""}`}>
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-20 uppercase opacity-60">Tamaño</span>
              {HEIGHTS.filter((o) => !o.value || o.value < meta.h).map((o) => (
                <button key={o.value} type="button" onClick={() => setHeight(o.value)} style={chip(height === o.value)} className="rounded-[3px] px-2 py-0.5">
                  {o.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-20 uppercase opacity-60">Calidad</span>
              {QUALITY.map((o) => (
                <button key={o.value} type="button" onClick={() => setQuality(o.value)} style={chip(quality === o.value)} className="rounded-[3px] px-2 py-0.5">
                  {o.label}
                </button>
              ))}
              <span className="ml-2 uppercase opacity-60">FPS</span>
              {[30, 60].map((f) => (
                <button key={f} type="button" onClick={() => setFps(f)} style={chip(fps === f)} className="rounded-[3px] px-2 py-0.5">
                  {f}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-20 uppercase opacity-60">Tramo</span>
              <label className="flex items-center gap-1">
                desde
                <input
                  type="number"
                  min={0}
                  max={maxStart}
                  step={1}
                  value={Math.round(start)}
                  onChange={(e) => setStart(Math.max(0, Math.min(maxStart, Number(e.target.value) || 0)))}
                  style={{ color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme }}
                  className="h-6 w-16 rounded px-1"
                />
                s
              </label>
              <button
                type="button"
                onClick={() => setStart(Math.min(maxStart, videoRef.current?.currentTime ?? 0))}
                style={chip(false)}
                className="rounded-[3px] px-2 py-0.5"
              >
                Desde aquí
              </button>
              <label className="flex items-center gap-1">
                dura
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={length}
                  onChange={(e) => setLength(Math.max(1, Math.min(600, Number(e.target.value) || 1)))}
                  style={{ color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme }}
                  className="h-6 w-16 rounded px-1"
                />
                s
              </label>
            </div>
            {out && (
              <p className="opacity-80">
                Salida: {out.w}×{out.h} · {fmtT(out.dur)} · sin audio · ≈ {mb(out.est)}
                {out.est > MAX_UPLOAD && <span className="text-amber-300"> (supera 50 MB: baja la calidad o acorta)</span>}
              </p>
            )}
            <p className="opacity-50">Tarda lo mismo que dura el tramo (se reproduce en tiempo real).</p>
          </div>
        )}

        {busy && (
          <div className="flex flex-col gap-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full origin-left transition-transform duration-300" style={{ backgroundColor: textTheme, transform: `scaleX(${progress})` }} />
            </div>
            <span className="text-center font-mono text-[11px] opacity-70">Optimizando… {Math.round(progress * 100)}%</span>
          </div>
        )}

        {result && (
          <p className="text-center font-mono text-xs">
            Listo: {mb(file.size)} → <b>{mb(result.size)}</b>
            {result.size > MAX_UPLOAD && <span className="text-red-300"> · aún supera 50 MB</span>}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={cancel} style={{ color: textTheme, outline: `1px solid ${textTheme}50` }} className="flex-1 rounded p-2 text-sm font-bold">
            {busy ? "Detener" : "Cancelar"}
          </button>
          {!result && file && file.size <= MAX_UPLOAD && !busy && (
            <button type="button" onClick={() => onDone(file)} style={{ color: textTheme, outline: `1px solid ${textTheme}50` }} className="flex-1 rounded p-2 text-sm font-bold">
              Subir original
            </button>
          )}
          {result ? (
            <button
              type="button"
              onClick={() => onDone(result)}
              disabled={result.size > MAX_UPLOAD}
              style={{ color: theme, backgroundColor: textTheme }}
              className="flex-1 rounded p-2 text-sm font-bold disabled:opacity-40"
            >
              Subir optimizado
            </button>
          ) : (
            <button
              type="button"
              onClick={encode}
              disabled={!meta || !mime || busy}
              style={{ color: theme, backgroundColor: textTheme }}
              className="flex flex-1 items-center justify-center gap-2 rounded p-2 text-sm font-bold disabled:opacity-40"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Optimizar
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
