"use client";
// Estudio de cámara:
// - Espejo: la cámara en vivo (reflejada como un espejo).
// - Cámara flotante: una ventanita siempre encima de todas las apps, para
//   que salgas en el video al grabar la pantalla (estilo Loom).
// - Grabar presentación (pantalla + micrófono + audio del sistema) o solo
//   la cámara. Todo ocurre en el navegador: nada se sube.
// Ampliada (ocupa las 2 columnas) muestra más opciones.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCamera,
  IconCameraOff,
  IconCircle,
  IconDownload,
  IconFlipVertical,
  IconLayoutGrid,
  IconMicrophone,
  IconVolume,
  IconPictureInPicture,
  IconPictureInPictureOff,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerRecordFilled,
  IconPlayerStop,
  IconScreenShare,
  IconSquare,
  IconTrash,
  IconVideo,
} from "@tabler/icons-react";
import styles from "../style.module.css";

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4",
];
const pickMime = () =>
  typeof MediaRecorder !== "undefined" ? MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? "" : "";

const PREFS_KEY = "ft-studio-prefs";
// Calidad de grabación: Ligera reduce a 720p y baja el bitrate (archivos ~3× más pequeños)
const QUALITY = {
  light: { label: "Ligera", fps: 30, bps: 1_500_000, audio: 96_000, maxW: 1280, maxH: 720, mbMin: 12 },
  normal: { label: "Normal", fps: 30, bps: 4_000_000, audio: 128_000, mbMin: 31 },
  smooth: { label: "Fluida 60 fps", fps: 60, bps: 8_000_000, audio: 128_000, mbMin: 61 },
};
const DEFAULT_PREFS = {
  camId: "",
  micId: "",
  mirror: true,
  zoom: 1,
  shape: "rect", // rect | circle (ventana flotante y vista)
  guides: false,
  quality: "normal", // light | normal | smooth
  delay: 3,
  sysAudio: true,
  mic: true,
};
const loadPrefs = () => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return {
      ...DEFAULT_PREFS,
      camId: typeof p.camId === "string" ? p.camId : "",
      micId: typeof p.micId === "string" ? p.micId : "",
      mirror: p.mirror !== false,
      zoom: Math.min(2, Math.max(1, Number(p.zoom) || 1)),
      shape: p.shape === "circle" ? "circle" : "rect",
      guides: !!p.guides,
      // Antes se guardaba fps (30/60): se traduce a la calidad equivalente
      quality: QUALITY[p.quality] ? p.quality : p.fps === 60 ? "smooth" : "normal",
      delay: [0, 3, 5].includes(p.delay) ? p.delay : 3,
      sysAudio: p.sysAudio !== false,
      mic: p.mic !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
};

const pad = (n) => String(n).padStart(2, "0");
const stamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
};
const formatBytes = (n) => (n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const heavy = (on) => window.dispatchEvent(new CustomEvent("ft:heavy-task", { detail: on }));
const camTransform = (p) => `${p.mirror ? "scaleX(-1) " : ""}scale(${p.zoom})`;

// Cronómetro aislado: solo este texto se actualiza cada segundo
function Elapsed({ startedAt, pausedMs, paused }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [paused]);
  const s = Math.max(0, Math.floor((Date.now() - startedAt - pausedMs()) / 1000));
  return (
    <span className="font-mono tabular-nums">
      {pad(Math.floor(s / 60))}:{pad(s % 60)}
    </span>
  );
}

// Nivel del micrófono: actualiza solo el transform de una barra (sin re-render)
function MicMeter({ track, color }) {
  const barRef = useRef(null);
  useEffect(() => {
    if (!track) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const id = setInterval(() => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128));
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(1, peak / 64)})`;
    }, 80);
    return () => {
      clearInterval(id);
      ctx.close().catch(() => {});
    };
  }, [track]);
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
      <span ref={barRef} className="block h-full origin-left rounded-full transition-transform duration-75" style={{ backgroundColor: color, transform: "scaleX(0)" }} />
    </span>
  );
}

export default function CameraStudio({ theme, textTheme, expanded = false, onToggleExpand }) {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [cam, setCam] = useState(null); // MediaStream de cámara (+ micrófono)
  const [camError, setCamError] = useState("");
  const [devices, setDevices] = useState({ cams: [], mics: [] });
  const [floating, setFloating] = useState(false);
  const [rec, setRec] = useState({ status: "idle", kind: null }); // idle | countdown | recording | paused
  const [countdown, setCountdown] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [takes, setTakes] = useState([]);
  const [current, setCurrent] = useState(null);

  const videoRef = useRef(null);
  const pipRef = useRef(null); // ventana de Document Picture-in-Picture
  const camRef = useRef(null);
  const recorderRef = useRef(null);
  const recStreamsRef = useRef([]);
  const audioCtxRef = useRef(null);
  const chunksRef = useRef([]);
  const pauseRef = useRef({ total: 0, since: 0 });
  const takesRef = useRef([]);

  const canScreen = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  const micTrack = cam?.getAudioTracks()[0] ?? null;
  const busy = rec.status !== "idle";

  useEffect(() => setPrefs(loadPrefs()), []);
  const updatePrefs = (patch) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  /* ---------- cámara ---------- */
  const listDevices = async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        cams: all.filter((d) => d.kind === "videoinput"),
        mics: all.filter((d) => d.kind === "audioinput"),
      });
    } catch {}
  };

  const stopCam = useCallback(() => {
    camRef.current?.getTracks().forEach((t) => t.stop());
    camRef.current = null;
    setCam(null);
    try {
      pipRef.current?.close();
    } catch {}
    pipRef.current = null;
    if (typeof document !== "undefined" && document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    setFloating(false);
  }, []);

  const startCam = async (p = prefs) => {
    if (!navigator.mediaDevices?.getUserMedia) return setCamError("Este navegador no permite usar la cámara");
    camRef.current?.getTracks().forEach((t) => t.stop());
    const video = { width: { ideal: 1920 }, height: { ideal: 1080 }, ...(p.camId ? { deviceId: { exact: p.camId } } : {}) };
    const audio = { echoCancellation: true, noiseSuppression: true, ...(p.micId ? { deviceId: { exact: p.micId } } : {}) };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video, audio });
    } catch (error) {
      try {
        // Sin micrófono disponible: solo cámara
        stream = await navigator.mediaDevices.getUserMedia({ video });
        toast("Micrófono no disponible: solo cámara", { icon: "🎙️" });
      } catch (e) {
        const err = e?.name || error?.name;
        setCamError(
          err === "NotAllowedError"
            ? "Permite el acceso a la cámara en tu navegador para usar el espejo"
            : err === "NotFoundError" || err === "OverconstrainedError"
              ? "No se encontró una cámara"
              : "No se pudo encender la cámara"
        );
        return;
      }
    }
    setCamError("");
    camRef.current = stream;
    setCam(stream);
    listDevices();
  };

  // El <video> del espejo se monta de nuevo al volver de ver una grabación
  const attachVideo = useCallback(
    (el) => {
      videoRef.current = el;
      if (el && el.srcObject !== cam) el.srcObject = cam;
    },
    [cam]
  );
  useEffect(() => {
    const pipVideo = pipRef.current?.document.querySelector("video");
    if (pipVideo) pipVideo.srcObject = cam;
  }, [cam]);

  // La ventana flotante sigue el espejo, el zoom y la forma
  useEffect(() => {
    const v = pipRef.current?.document.querySelector("video");
    if (!v) return;
    v.style.transform = camTransform(prefs);
    v.style.borderRadius = prefs.shape === "circle" ? "50%" : "0";
  }, [prefs, floating]);

  const openFloating = async () => {
    if (!cam) return;
    const circle = prefs.shape === "circle";
    // 1) Chrome / Edge: ventana propia, con reflejo y forma
    if ("documentPictureInPicture" in window) {
      try {
        const win = await window.documentPictureInPicture.requestWindow({ width: circle ? 260 : 360, height: circle ? 260 : 220 });
        win.document.title = "Cámara";
        win.document.body.style.cssText = "margin:0;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center;height:100vh";
        const v = win.document.createElement("video");
        v.autoplay = true;
        v.muted = true;
        v.playsInline = true;
        v.srcObject = cam;
        v.style.cssText = `width:100%;height:100%;object-fit:cover;transform:${camTransform(prefs)};border-radius:${circle ? "50%" : "0"}`;
        if (circle) v.style.aspectRatio = "1";
        win.document.body.append(v);
        v.play().catch(() => {});
        win.addEventListener("pagehide", () => {
          pipRef.current = null;
          setFloating(false);
        });
        pipRef.current = win;
        setFloating(true);
        return;
      } catch {
        // sigue con la ventana flotante estándar
      }
    }
    // 2) Safari y otros: imagen en imagen estándar (sin reflejo ni forma)
    const v = videoRef.current;
    if (v && document.pictureInPictureEnabled && v.requestPictureInPicture) {
      try {
        await v.requestPictureInPicture();
        v.addEventListener("leavepictureinpicture", () => setFloating(false), { once: true });
        setFloating(true);
        if (prefs.mirror || circle) toast("En este navegador la cámara flotante no se refleja ni puede ser redonda (en Chrome sí)", { icon: "ℹ️", duration: 5000 });
        return;
      } catch (e) {
        toast.error(`No se pudo abrir la cámara flotante (${e?.name || "error"}). Prueba de nuevo o usa Chrome.`);
        return;
      }
    }
    // 3) Firefox: no deja abrirla desde la página, pero tiene su propio botón
    const firefox = /firefox/i.test(navigator.userAgent);
    toast.error(
      firefox
        ? "Firefox no deja abrirla desde aquí: pasa el mouse sobre el video y usa su botón «Imagen en imagen»"
        : "Tu navegador no permite ventanas flotantes: usa Chrome o Edge",
      { duration: 6000 }
    );
  };
  const closeFloating = () => {
    try {
      pipRef.current?.close();
    } catch {}
    pipRef.current = null;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    setFloating(false);
  };

  /* ---------- grabación ---------- */
  const releaseRec = () => {
    recStreamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    recStreamsRef.current = [];
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  };
  const pausedMs = () => pauseRef.current.total + (pauseRef.current.since ? Date.now() - pauseRef.current.since : 0);

  const record = async (kind) => {
    if (busy) return;
    const mimeType = pickMime();
    const q = QUALITY[prefs.quality] || QUALITY.normal;
    let stream;
    let ended = null; // pista cuyo fin detiene la grabación
    try {
      if (kind === "screen") {
        const screen = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: q.fps }, ...(q.maxW ? { width: { max: q.maxW }, height: { max: q.maxH } } : {}) },
          audio: prefs.sysAudio,
        });
        recStreamsRef.current = [screen];
        ended = screen.getVideoTracks()[0];
        if (prefs.sysAudio && !screen.getAudioTracks().length) {
          toast("No se compartió audio del sistema: marca «Compartir audio» en el diálogo", { icon: "🔇" });
        }
        // Micrófono: el de la cámara encendida o uno nuevo
        let micStream = null;
        if (prefs.mic && micTrack) micStream = new MediaStream([micTrack.clone()]);
        else if (prefs.mic) {
          try {
            micStream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, ...(prefs.micId ? { deviceId: { exact: prefs.micId } } : {}) },
            });
          } catch {
            toast("Micrófono no disponible: se grabará sin él", { icon: "🎙️" });
          }
        }
        // Mezcla audio del sistema + micrófono en una sola pista
        const sources = [screen.getAudioTracks().length ? screen : null, micStream].filter(Boolean);
        if (sources.length) {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const dest = ctx.createMediaStreamDestination();
          sources.forEach((s) => ctx.createMediaStreamSource(s).connect(dest));
          sources.forEach((s) => s !== screen && recStreamsRef.current.push(s));
          stream = new MediaStream([...screen.getVideoTracks(), ...dest.stream.getAudioTracks()]);
        } else {
          stream = screen;
        }
      } else {
        if (!cam) return;
        const v = cam.getVideoTracks()[0].clone();
        if (q.maxW) await v.applyConstraints({ width: { max: q.maxW }, height: { max: q.maxH } }).catch(() => {});
        const tracks = [v, ...(prefs.mic && micTrack ? [micTrack.clone()] : [])];
        stream = new MediaStream(tracks);
        recStreamsRef.current = [stream];
      }
    } catch (error) {
      releaseRec();
      if (error?.name !== "NotAllowedError") toast.error("No se pudo empezar a grabar");
      return;
    }

    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: q.bps,
      audioBitsPerSecond: q.audio,
    });
    chunksRef.current = [];
    let beganAt = 0;
    recorder.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    recorder.onstop = () => {
      heavy(false);
      const type = recorder.mimeType || mimeType || "video/webm";
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      releaseRec();
      recorderRef.current = null;
      setRec({ status: "idle", kind: null });
      if (blob.size) {
        const ext = type.includes("mp4") ? "mp4" : "webm";
        const id = Date.now();
        const duration = Math.round((Date.now() - beganAt - pausedMs()) / 1000);
        const name = `${kind === "screen" ? "presentacion" : "camara"}_${stamp()}.${ext}`;
        setTakes((list) => [{ id, url: URL.createObjectURL(blob), size: blob.size, name, duration, kind }, ...list]);
        setCurrent(id);
      }
    };
    // "Dejar de compartir" en la barra del navegador
    ended?.addEventListener("ended", () => recorder.state !== "inactive" && recorder.stop());

    setRec({ status: "countdown", kind });
    for (let n = prefs.delay; n > 0; n--) {
      setCountdown(n);
      await wait(1000);
      if (ended && ended.readyState === "ended") {
        setCountdown(0);
        setRec({ status: "idle", kind: null });
        releaseRec();
        return;
      }
    }
    setCountdown(0);
    beganAt = Date.now();
    pauseRef.current = { total: 0, since: 0 };
    recorder.start(1000);
    recorderRef.current = recorder;
    setStartedAt(beganAt);
    setCurrent(null);
    setRec({ status: "recording", kind });
    heavy(true); // pausa el video de fondo mientras grabas
  };

  const stop = () => recorderRef.current?.stop();
  const togglePause = () => {
    const r = recorderRef.current;
    if (!r) return;
    if (r.state === "recording") {
      r.pause();
      pauseRef.current.since = Date.now();
      setRec((s) => ({ ...s, status: "paused" }));
    } else if (r.state === "paused") {
      r.resume();
      pauseRef.current.total += Date.now() - pauseRef.current.since;
      pauseRef.current.since = 0;
      setRec((s) => ({ ...s, status: "recording" }));
    }
  };

  const saveTake = (t) => {
    const a = document.createElement("a");
    a.href = t.url;
    a.download = t.name;
    a.click();
  };
  const discard = (id) => {
    setTakes((list) => {
      const t = list.find((x) => x.id === id);
      if (t) URL.revokeObjectURL(t.url);
      return list.filter((x) => x.id !== id);
    });
    if (current === id) setCurrent(null);
  };

  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);
  // Al cerrar la herramienta: apagar todo
  useEffect(
    () => () => {
      if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
      releaseRec();
      stopCam();
      heavy(false);
      takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  /* ---------- UI ---------- */
  const seg = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme });
  const label = "font-mono text-[10px] uppercase tracking-widest opacity-60";
  const outline = { border: `1px solid ${textTheme}40` };
  const result = takes.find((t) => t.id === current) ?? null;
  const circle = prefs.shape === "circle";

  const iconBtn = (on, onClick, title, Icon, disabled = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      aria-label={title}
      title={title}
      style={on ? { ...seg(true), border: `1px solid ${textTheme}` } : outline}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] transition-opacity hover:opacity-80 disabled:opacity-30"
    >
      <Icon size={20} />
    </button>
  );

  const preview = (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[4px] bg-black">
      {result && !busy ? (
        <video key={result.id} src={result.url} controls preload="metadata" className="h-full w-full object-contain" />
      ) : cam ? (
        <div className={circle ? "relative aspect-square h-full max-h-full max-w-full overflow-hidden rounded-full" : "relative h-full w-full overflow-hidden"}>
          <video ref={attachVideo} autoPlay muted playsInline className="h-full w-full object-cover" style={{ transform: camTransform(prefs) }} />
          {prefs.guides && (
            <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className="border border-white/20" />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 p-4 text-center">
          <IconCameraOff size={44} stroke={1.3} className="opacity-50" />
          <p className="max-w-xs font-mono text-xs opacity-70">{camError || "Enciende la cámara para verte como en un espejo"}</p>
          <button
            type="button"
            onClick={() => startCam()}
            style={{ backgroundColor: textTheme, color: theme }}
            className="flex h-10 items-center gap-2 rounded-[3px] px-4 text-sm font-bold hover:opacity-80"
          >
            <IconCamera size={18} /> Encender cámara
          </button>
        </div>
      )}

      {countdown > 0 && (
        <div role="timer" aria-live="assertive" aria-label={`La grabación empieza en ${countdown}`} className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-black/70">
          <span key={countdown} className="ft-rise font-mono text-7xl font-bold tabular-nums">
            {countdown}
          </span>
          <span className="font-mono text-xs uppercase tracking-widest text-ft-ink/60">Prepárate…</span>
        </div>
      )}
      {(rec.status === "recording" || rec.status === "paused") && (
        <span className="absolute left-2 top-2 flex items-center gap-2 rounded-[3px] bg-black/70 px-2 py-1 font-mono text-xs">
          <span className={`h-2 w-2 rounded-full bg-ft-danger ${rec.status === "recording" ? "shadow-[0_0_8px_rgb(var(--ft-danger-rgb))]" : "opacity-40"}`} />
          {rec.kind === "screen" ? "Grabando pantalla" : "Grabando cámara"}
        </span>
      )}
      {floating && !busy && cam && !result && (
        <span className="absolute right-2 top-2 rounded-[3px] bg-black/70 px-2 py-1 font-mono text-[10px] uppercase tracking-widest">Flotando</span>
      )}
    </div>
  );

  const controls = (
    <div className="flex shrink-0 flex-col gap-2">
      {busy && countdown === 0 ? (
        <div className="flex items-center justify-center gap-3">
          <span className="text-lg">
            <Elapsed startedAt={startedAt} pausedMs={pausedMs} paused={rec.status === "paused"} />
          </span>
          {iconBtn(false, togglePause, rec.status === "paused" ? "Reanudar" : "Pausar", rec.status === "paused" ? IconPlayerPlay : IconPlayerPause)}
          <button
            type="button"
            onClick={stop}
            style={{ border: `1px solid ${textTheme}` }}
            className="flex h-10 items-center gap-2 rounded-[3px] px-4 font-bold hover:opacity-80"
          >
            <IconPlayerStop size={20} /> Detener
          </button>
        </div>
      ) : result && !busy ? (
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] opacity-60">
            {result.name} · {formatBytes(result.size)}
          </span>
          <button type="button" onClick={() => discard(result.id)} className="flex items-center gap-1 rounded-[3px] px-2 py-1.5 font-mono text-xs opacity-70 hover:bg-white/10">
            <IconTrash size={16} /> Descartar
          </button>
          <button type="button" onClick={() => setCurrent(null)} style={outline} className="rounded-[3px] px-3 py-1.5 text-sm font-semibold hover:bg-white/10">
            Volver
          </button>
          <button type="button" onClick={() => saveTake(result)} style={{ backgroundColor: textTheme, color: theme }} className="flex items-center gap-1 rounded-[3px] px-3 py-1.5 text-sm font-bold hover:opacity-80">
            <IconDownload size={16} /> Descargar
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            {iconBtn(!!cam, () => (cam ? stopCam() : startCam()), cam ? "Apagar cámara" : "Encender cámara", cam ? IconCamera : IconCameraOff, busy)}
            {iconBtn(prefs.mirror, () => updatePrefs({ mirror: !prefs.mirror }), "Efecto espejo", IconFlipVertical, !cam)}
            {iconBtn(floating, () => (floating ? closeFloating() : openFloating()), floating ? "Cerrar cámara flotante" : "Cámara flotante (encima de todo)", floating ? IconPictureInPictureOff : IconPictureInPicture, !cam)}
            {iconBtn(circle, () => updatePrefs({ shape: circle ? "rect" : "circle" }), circle ? "Forma: círculo" : "Forma: rectángulo", circle ? IconCircle : IconSquare, !cam)}
            {iconBtn(prefs.guides, () => updatePrefs({ guides: !prefs.guides }), "Guías de encuadre", IconLayoutGrid, !cam)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {canScreen && (
              <button
                type="button"
                onClick={() => record("screen")}
                disabled={busy}
                style={{ backgroundColor: textTheme, color: theme }}
                className="flex h-11 items-center justify-center gap-2 rounded-[3px] text-sm font-bold hover:opacity-80 disabled:opacity-50"
              >
                <IconScreenShare size={18} /> Grabar presentación
              </button>
            )}
            <button
              type="button"
              onClick={() => record("camera")}
              disabled={busy || !cam}
              style={{ border: `1px solid ${textTheme}` }}
              className={`flex h-11 items-center justify-center gap-2 rounded-[3px] text-sm font-bold hover:bg-white/10 disabled:opacity-40 ${canScreen ? "" : "col-span-2"}`}
            >
              <IconVideo size={18} /> Grabar cámara
            </button>
          </div>
          {/* Lo esencial de la antigua grabadora, también en la vista pequeña */}
          {!expanded && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <div role="radiogroup" aria-label="Calidad" className="flex rounded-[3px] p-0.5" style={outline}>
                {Object.entries(QUALITY).map(([k, v]) => (
                  <button key={k} type="button" role="radio" aria-checked={prefs.quality === k} onClick={() => updatePrefs({ quality: k })} style={seg(prefs.quality === k)} className="rounded-[2px] px-2 py-0.5">
                    {v.label}
                  </button>
                ))}
              </div>
              <button type="button" aria-pressed={prefs.mic} onClick={() => updatePrefs({ mic: !prefs.mic })} style={prefs.mic ? seg(true) : outline} className="flex items-center gap-1 rounded-[3px] px-2 py-1" title="Incluir micrófono">
                <IconMicrophone size={13} /> Micro
              </button>
              {canScreen && (
                <button type="button" aria-pressed={prefs.sysAudio} onClick={() => updatePrefs({ sysAudio: !prefs.sysAudio })} style={prefs.sysAudio ? seg(true) : outline} className="flex items-center gap-1 rounded-[3px] px-2 py-1" title="Incluir audio del sistema en la presentación">
                  <IconVolume size={13} /> Audio
                </button>
              )}
            </div>
          )}
          <p className="font-mono text-[10px] leading-relaxed opacity-50">
            ≈ {QUALITY[prefs.quality]?.mbMin ?? 31} MB por minuto · {cam && !floating && canScreen
              ? "Abre la cámara flotante antes de grabar la presentación para salir en el video."
              : "La presentación graba tu pantalla con el micrófono y el audio del sistema."}
          </p>
        </>
      )}
    </div>
  );

  const select = (value, onChange, list, empty, aria) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={aria}
      className="h-9 w-full min-w-0 rounded-[3px] bg-black/40 px-2 font-mono text-xs"
      style={outline}
    >
      <option value="">{empty}</option>
      {list.map((d, i) => (
        <option key={d.deviceId || i} value={d.deviceId}>
          {d.label || `${aria} ${i + 1}`}
        </option>
      ))}
    </select>
  );

  const toggle = (on, onChange, text) => (
    <label className="flex items-center gap-2 font-mono text-[11px]">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: textTheme }} />
      {text}
    </label>
  );

  // Panel extra (solo ampliada)
  const panel = (
    <div style={{ "--theme": textTheme }} className={`flex min-h-0 flex-col gap-4 overflow-y-auto px-0.5 pr-1.5 ${styles.scrollContainer}`}>
      <section className="flex flex-col gap-1.5">
        <span className={label}>Cámara</span>
        {select(
          prefs.camId,
          (camId) => {
            const next = { ...prefs, camId };
            updatePrefs({ camId });
            if (cam) startCam(next);
          },
          devices.cams,
          "Predeterminada",
          "Cámara"
        )}
        <label className="flex items-center gap-2 font-mono text-xs">
          <span className="w-12 shrink-0 text-[10px] uppercase tracking-widest opacity-60">Zoom</span>
          <input type="range" min={1} max={2} step={0.05} value={prefs.zoom} onChange={(e) => updatePrefs({ zoom: Number(e.target.value) })} className="flex-1" style={{ accentColor: textTheme }} disabled={!cam} />
          <span className="w-10 text-right tabular-nums">{prefs.zoom.toFixed(2)}×</span>
        </label>
      </section>

      <section className="flex flex-col gap-1.5">
        <span className={label}>Micrófono</span>
        {select(
          prefs.micId,
          (micId) => {
            const next = { ...prefs, micId };
            updatePrefs({ micId });
            if (cam) startCam(next);
          },
          devices.mics,
          "Predeterminado",
          "Micrófono"
        )}
        {micTrack ? <MicMeter track={micTrack} color={textTheme} /> : <span className="font-mono text-[10px] opacity-50">Enciende la cámara para probar el micrófono</span>}
      </section>

      <section className="flex flex-col gap-1.5">
        <span className={label}>Grabación</span>
        {toggle(prefs.mic, (mic) => updatePrefs({ mic }), "Incluir micrófono")}
        {canScreen && toggle(prefs.sysAudio, (sysAudio) => updatePrefs({ sysAudio }), "Incluir audio del sistema (presentación)")}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {[
            ["quality", "Calidad", Object.entries(QUALITY).map(([k, v]) => [k, v.label])],
            ["delay", "Cuenta atrás", [[0, "No"], [3, "3 s"], [5, "5 s"]]],
          ].map(([key, name, opts]) => (
            <div key={key} className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">{name}</span>
              <div role="radiogroup" aria-label={name} className="flex rounded-[3px] p-0.5" style={outline}>
                {opts.map(([v, t]) => (
                  <button key={v} type="button" role="radio" aria-checked={prefs[key] === v} onClick={() => updatePrefs({ [key]: v })} style={seg(prefs[key] === v)} className="rounded-[2px] px-2 py-0.5 font-mono text-[11px]">
                    {t}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="font-mono text-[10px] leading-relaxed opacity-50">
          En Mac, el audio de una pestaña de Chrome siempre se puede compartir; el de toda la pantalla depende de tu navegador y versión de macOS.
        </p>
      </section>

      <section className="flex min-h-0 flex-col gap-1.5">
        <span className={label}>Grabaciones de esta sesión · {takes.length}</span>
        {takes.length ? (
          <ul className="flex flex-col gap-1">
            {takes.map((t) => (
              <li key={t.id} className="flex items-center gap-2 rounded-[3px] bg-white/5 px-2 py-1.5" style={current === t.id ? { outline: `1px solid ${textTheme}` } : undefined}>
                <button type="button" onClick={() => setCurrent(t.id)} aria-label={`Ver ${t.name}`} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-80">
                  {t.kind === "screen" ? <IconScreenShare size={16} className="shrink-0" /> : <IconVideo size={16} className="shrink-0" />}
                  <span className="truncate font-mono text-xs">{t.name}</span>
                </button>
                <span className="shrink-0 font-mono text-[11px] tabular-nums opacity-50">
                  {pad(Math.floor(t.duration / 60))}:{pad(t.duration % 60)} · {formatBytes(t.size)}
                </span>
                <button type="button" onClick={() => saveTake(t)} aria-label={`Descargar ${t.name}`} className="rounded-[3px] p-1 hover:bg-white/10">
                  <IconDownload size={16} />
                </button>
                <button type="button" onClick={() => discard(t.id)} aria-label={`Descartar ${t.name}`} className="rounded-[3px] p-1 opacity-60 hover:bg-white/10">
                  <IconTrash size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="font-mono text-[11px] opacity-40">Aún no hay grabaciones. Se borran al cerrar la página.</p>
        )}
      </section>
    </div>
  );

  return (
    <div style={{ border: `2px solid ${theme}`, color: textTheme }} className="flex h-full w-full flex-col overflow-hidden rounded-xl">
      <div style={{ backgroundColor: theme }} className="relative flex h-14 shrink-0 items-center justify-center px-2">
        <div className="ft-title text-xl font-bold uppercase">Estudio de cámara</div>
        {takes.length > 0 && !expanded && (
          <span className="absolute left-3 flex items-center gap-1 font-mono text-[10px] opacity-60" title="Grabaciones de esta sesión">
            <IconPlayerRecordFilled size={12} /> {takes.length}
          </span>
        )}
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar: más espacio y más opciones"}
            className="absolute right-2 hidden rounded p-2 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>

      <div className={`grid min-h-0 flex-1 gap-3 p-3 ${expanded ? "md:grid-cols-[minmax(0,1fr)_320px]" : "grid-cols-1"}`}>
        <div className="flex min-h-0 flex-col gap-3">
          {preview}
          {controls}
        </div>
        {expanded && <div className="hidden min-h-0 md:flex md:flex-col">{panel}</div>}
      </div>
    </div>
  );
}
