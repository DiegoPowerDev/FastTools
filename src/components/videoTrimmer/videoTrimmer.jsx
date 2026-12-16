"use client";
import { authFetch } from "@/lib/authFetch";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState, useEffect, useRef, useCallback } from "react";
import { getAuth } from "firebase/auth";
import {
  IconBracketsContain,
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
} from "@tabler/icons-react";
import { Button } from "../ui/button";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils";

const MIN_GAP = 0.5; // duración mínima del recorte (s)
const SPEEDS = [0.5, 1, 1.5, 2];
const FORMATS = [
  { id: "mp4", label: "MP4", hint: "compatible con todo" },
  { id: "webm", label: "WEBM", hint: "ligero para la web" },
  { id: "gif", label: "GIF", hint: "sin audio · clips cortos" },
];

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

export default function VideoTrimmer({ theme, textTheme }) {
  const uid = getAuth().currentUser?.uid;

  const [videoUrl, setVideoUrl] = useState(null);
  const [orientation, setOrientation] = useState("horizontal");
  const [cutStart, setCutStart] = useState(0);
  const [cutEnd, setCutEnd] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [formatExport, setFormatExport] = useState("mp4");
  const [isLoading, setIsLoading] = useState(true);
  const [upload, setUpload] = useState(null); // { pct, name } mientras sube
  const [exportStage, setExportStage] = useState(null); // "preparando" | "descargando"
  const [dragging, setDragging] = useState(null); // "start" | "end" | "playhead"
  const [fileOver, setFileOver] = useState(false);
  const [loop, setLoop] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const videoRef = useRef(null);
  const timelineRef = useRef(null);
  const fileInputRef = useRef(null);
  const range = useRef({ start: 0, end: 0, loop: false });
  range.current = { start: cutStart, end: cutEnd, loop };

  // Video temporal guardado
  useEffect(() => {
    if (!uid) return setIsLoading(false);
    (async () => {
      try {
        const res = await authFetch("/api/get-temp-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid }),
        });
        const data = await res.json();
        if (data.exists) setVideoUrl(data.url);
      } catch (error) {
        console.error("Error cargando el video:", error);
        toast.error("No se pudo cargar el video");
      } finally {
        setIsLoading(false);
      }
    })();
  }, [uid]);

  // Eventos del video
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onMeta = () => {
      setDuration(video.duration);
      setCutStart(0);
      setCutEnd(video.duration);
      setOrientation(video.videoWidth < video.videoHeight ? "vertical" : "horizontal");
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
    if (!videoUrl || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
    const step = e.shiftKey ? 1 : 0.1;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") togglePlay();
    else if (k === "i") setIn();
    else if (k === "o") setOut();
    else if (k === "l") setLoop((v) => !v);
    else if (k === "m") setMuted((v) => !v);
    else if (e.key === "ArrowLeft") seek(Math.max(cutStart, (videoRef.current?.currentTime ?? 0) - step));
    else if (e.key === "ArrowRight") seek(Math.min(cutEnd, (videoRef.current?.currentTime ?? 0) + step));
    else if (e.key === "Home") seek(cutStart);
    else if (e.key === "End") seek(cutEnd);
    else return;
    e.preventDefault();
  };

  const pickFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) return toast.error("Selecciona un archivo de video válido.");
    uploadTemp(file);
  };

  // Subida directa a Cloudinary con progreso
  const uploadTemp = async (file) => {
    setUpload({ pct: 0, name: file.name });
    try {
      const sig = await authFetch("/api/get-upload-signature", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid }),
      });
      if (!sig.ok) throw new Error("No se pudo obtener la firma de subida");
      const { signature, timestamp, cloudName, apiKey, folder, publicId } = await sig.json();

      const formData = new FormData();
      formData.append("file", file);
      formData.append("signature", signature);
      formData.append("timestamp", timestamp);
      formData.append("api_key", apiKey);
      formData.append("folder", folder);
      formData.append("public_id", publicId);

      const data = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`);
        xhr.upload.onprogress = (e) => e.lengthComputable && setUpload({ pct: e.loaded / e.total, name: file.name });
        xhr.onload = () => {
          let json = {};
          try {
            json = JSON.parse(xhr.responseText);
          } catch {}
          if (xhr.status >= 200 && xhr.status < 300) resolve(json);
          else reject(new Error(json.error?.message || "Falló la subida"));
        };
        xhr.onerror = () => reject(new Error("Error de red al subir el video"));
        xhr.send(formData);
      });

      if (!data.secure_url) throw new Error("Cloudinary no devolvió la URL del video");
      setVideoUrl(`${data.secure_url}?v=${Date.now()}`);
      setCurrentTime(0);
      toast.success("¡Video subido!");
    } catch (error) {
      console.error("Error subiendo el video:", error);
      toast.error(error.message || "No se pudo subir el video; inténtalo más tarde.");
    } finally {
      setUpload(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const deleteTemp = async () => {
    setConfirmDelete(false);
    try {
      await authFetch("/api/delete-temp-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid }),
      });
      setVideoUrl(null);
      setCutStart(0);
      setCutEnd(0);
      setDuration(0);
      setCurrentTime(0);
      setOrientation("horizontal");
      toast.success("Video eliminado");
    } catch (error) {
      console.error("Error eliminando el video:", error);
      toast.error("Error del servidor.");
    }
  };

  const exportVideo = async () => {
    const format = formatExport;
    setExportStage("preparando");
    const toastId = "download";
    try {
      const fileName = `video_recortado_${Date.now()}.${format}`;
      toast.loading("Preparando tu video…", { id: toastId });
      const response = await authFetch("/api/get-download-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, cutStart: cutStart.toFixed(2), cutEnd: cutEnd.toFixed(2), format, fileName }),
      });
      if (response.status === 423) {
        toast.error("El video aún se está procesando. Espera un momento y vuelve a intentarlo.", { id: toastId, duration: 5000 });
        return;
      }
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "No se pudo generar la descarga");
      }
      const { downloadUrl } = await response.json();

      setExportStage("descargando");
      toast.loading("Descargando video…", { id: toastId });
      const videoResponse = await fetch(downloadUrl);
      if (!videoResponse.ok) throw new Error(`Falló la descarga: ${videoResponse.status}`);
      const blob = await videoResponse.blob();
      const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      toast.success(`¡Video descargado! (${sizeMB} MB)`, { id: toastId, duration: 4000 });
    } catch (error) {
      console.error("Error exportando el video:", error);
      toast.error(error.message || "Error al descargar el video", { id: toastId });
    } finally {
      setExportStage(null);
    }
  };

  const pct = (t) => (duration ? (t / duration) * 100 : 0);
  const startPercent = pct(cutStart);
  const endPercent = pct(cutEnd);
  const progressPercent = pct(currentTime);
  const clipLength = Math.max(cutEnd - cutStart, 0);
  const ctrl = { backgroundColor: theme, color: textTheme, border: `1px solid ${textTheme}40` };
  const toggleStyle = (on) => (on ? { backgroundColor: textTheme, color: theme, border: `1px solid ${textTheme}` } : ctrl);

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90`, color: textTheme }}
      className="flex h-full w-full flex-col overflow-hidden rounded-xl outline-none"
    >
      <div style={{ backgroundColor: theme }} className="relative flex h-14 w-full shrink-0 items-center justify-center px-4">
        <div className="ft-title text-xl font-bold uppercase">Recortar video</div>
        {videoUrl && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            title="Eliminar video"
            aria-label="Eliminar video"
            className="absolute right-3 rounded-[3px] p-2 transition-transform duration-200 hover:scale-110"
          >
            <IconTrash size={22} />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center p-10">
          <IconLoader2 className="animate-spin" size={28} />
        </div>
      ) : !videoUrl ? (
        /* ---------- Subida ---------- */
        <div className="flex flex-1 items-center justify-center p-4">
          <input ref={fileInputRef} type="file" accept="video/*" onChange={(e) => pickFile(e.target.files?.[0])} className="hidden" id="video-upload" disabled={!!upload} />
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
              if (!upload) pickFile(e.dataTransfer.files?.[0]);
            }}
            style={{ borderColor: fileOver ? textTheme : `${textTheme}60` }}
            className={cn(
              "ft-drop flex min-h-48 w-full max-w-xl cursor-pointer flex-col items-center justify-center gap-3 rounded-[8px] border-2 border-dashed p-6 text-center transition-transform duration-200",
              fileOver && "scale-[1.02]",
              upload && "cursor-wait"
            )}
          >
            {upload ? (
              <>
                <IconLoader2 size={30} className="animate-spin" />
                <span className="max-w-full truncate font-mono text-xs opacity-70">{upload.name}</span>
                <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
                  <div className="h-full origin-left rounded-full transition-transform duration-200" style={{ backgroundColor: textTheme, transform: `scaleX(${upload.pct})` }} />
                </div>
                <span className="font-mono text-sm font-bold tabular-nums">Subiendo… {Math.round(upload.pct * 100)}%</span>
              </>
            ) : (
              <>
                <IconUpload size={32} className="transition-transform duration-200 group-hover:-translate-y-1" />
                <span className="font-semibold">{fileOver ? "¡Suéltalo!" : "Arrastra un video o haz clic para subirlo"}</span>
                <span className="font-mono text-[11px] opacity-60">Recorta y exporta a MP4 · WEBM · GIF</span>
              </>
            )}
          </label>
        </div>
      ) : (
        /* ---------- Editor ---------- */
        <div className={cn("flex min-h-0 flex-1 flex-col gap-2 p-3", orientation === "vertical" && "lg:flex-row lg:gap-3")}>
          {/* Caja de alto fijo: el video se ajusta dentro (object-contain) y
              nunca empuja los controles fuera de la tarjeta al cargar */}
          <div
            className={cn(
              "flex min-h-[120px] flex-1 items-center justify-center overflow-hidden rounded-[6px] bg-black/60",
              orientation === "vertical" && "lg:h-full lg:w-[38%] lg:flex-none"
            )}
          >
            <video
              ref={videoRef}
              src={videoUrl}
              preload="metadata"
              playsInline
              onClick={togglePlay}
              className="h-full w-full cursor-pointer rounded object-contain"
              crossOrigin="anonymous"
            />
          </div>

          <div className={cn("flex max-h-[70%] min-h-0 shrink-0 flex-col gap-2 overflow-y-auto overscroll-contain", orientation === "vertical" && "lg:max-h-none lg:flex-1")}>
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
              <button type="button" onClick={() => setLoop((v) => !v)} title="Repetir el tramo (L)" aria-pressed={loop} style={toggleStyle(loop)} className="rounded-[6px] p-2 transition-transform active:scale-95">
                <IconRepeat size={18} />
              </button>
              <button type="button" onClick={() => setMuted((v) => !v)} title="Silenciar (M)" aria-pressed={muted} style={toggleStyle(muted)} className="rounded-[6px] p-2 transition-transform active:scale-95">
                {muted ? <IconVolumeOff size={18} /> : <IconVolume size={18} />}
              </button>
              <button
                type="button"
                onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])}
                title="Velocidad de reproducción"
                style={ctrl}
                className="min-w-[52px] rounded-[6px] px-2 py-2 font-mono text-xs font-bold transition-transform active:scale-95"
              >
                {speed}×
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
              className={cn("relative touch-none select-none rounded-[6px] cursor-pointer", orientation === "horizontal" ? "h-10" : "h-12")}
            >
              <div className="absolute inset-0 rounded-[6px] bg-white/5" />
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

            <div className="flex items-center justify-between font-mono text-xs">
              <span>
                Duración del recorte: <b className="tabular-nums">{formatTime(clipLength)}</b>
                <span className="opacity-50"> / {formatTime(duration)}</span>
              </span>
              {formatExport === "gif" && clipLength > 15 && <span className="text-yellow-400">⚠ GIF largo: pesará mucho</span>}
            </div>

            {/* Exportar */}
            <div style={{ backgroundColor: theme }} className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] p-2">
              <span className="hidden font-semibold uppercase md:inline">Exportar</span>
              <div className="flex flex-1 items-center justify-end gap-2">
                <Select value={formatExport} onValueChange={setFormatExport}>
                  <SelectTrigger style={{ color: textTheme, border: `1px solid ${textTheme}` }} className="w-[150px] bg-black" aria-label="Formato de exportación">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent style={{ color: textTheme, backgroundColor: "black", border: `1px solid ${textTheme}` }}>
                    {FORMATS.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.label} <span className="opacity-50">· {f.hint}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  style={{ backgroundColor: textTheme, color: theme }}
                  onClick={exportVideo}
                  disabled={!!exportStage || clipLength < MIN_GAP}
                  className="h-10 px-4 font-bold transition-transform active:scale-95"
                >
                  {exportStage ? <IconLoader2 size={18} className="animate-spin" /> : <IconDownload size={18} />}
                  {exportStage === "preparando" ? "Preparando…" : exportStage === "descargando" ? "Descargando…" : "Descargar"}
                </Button>
              </div>
            </div>
            <p className="hidden text-center font-mono text-[10px] opacity-40 md:block">
              Espacio reproducir · I / O marcar · ← → mover 0.1 s (Shift: 1 s) · L repetir · M silenciar
            </p>
          </div>
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar el video?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Se borrará el video subido. Podrás subir otro después.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-transparent" style={{ color: textTheme, border: `1px solid ${textTheme}60` }}>
              Cancelar
            </AlertDialogCancel>
            <Button variant="destructive" className="h-10 font-bold" onClick={deleteTemp}>
              Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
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
