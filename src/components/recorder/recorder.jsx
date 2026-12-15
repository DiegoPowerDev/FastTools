"use client";
import React, { useState, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import {
  IconVolume,
  IconScreenShare,
  IconPlayerStop,
  IconPlayerPause,
  IconPlayerPlay,
  IconMicrophone,
  IconDownload,
  IconTrash,
} from "@tabler/icons-react";

// Primer formato que el navegador sabe grabar (Safari no graba WebM)
const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4",
];
const pickMime = () =>
  typeof MediaRecorder !== "undefined" ? MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? "" : "";

const MODES = [
  { id: "screen", title: "Pantalla", hint: "Solo video", icons: [IconScreenShare] },
  { id: "system", title: "Pantalla + audio", hint: "Sonido de pestaña o sistema", icons: [IconScreenShare, IconVolume] },
  { id: "mic", title: "Pantalla + micro", hint: "Sonido + tu voz", icons: [IconScreenShare, IconMicrophone] },
];

const pad = (n) => String(n).padStart(2, "0");
const stamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
};
const formatBytes = (n) => (n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

// Cronómetro aislado: solo este componente se re-renderiza cada segundo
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

export default function Recorder({ theme, textTheme }) {
  const [status, setStatus] = useState("idle"); // idle | recording | paused
  const [mode, setMode] = useState(null);
  const [result, setResult] = useState(null); // { url, size, ext, name }
  const [startedAt, setStartedAt] = useState(0);
  const recorderRef = useRef(null);
  const streamsRef = useRef([]);
  const audioCtxRef = useRef(null);
  const chunksRef = useRef([]);
  const pauseRef = useRef({ total: 0, since: 0 });

  const releaseMedia = () => {
    // Cierra la captura de pantalla y el micrófono (quita el aviso de "compartiendo")
    streamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streamsRef.current = [];
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  };

  useEffect(
    () => () => {
      if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
      releaseMedia();
    },
    []
  );
  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);

  const start = async (id) => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return toast.error("Este navegador no permite grabar la pantalla");
    }
    const mimeType = pickMime();
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: id !== "screen",
      });
      streamsRef.current = [screen];
      let stream = screen;

      if (id === "mic") {
        let mic = null;
        try {
          mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          streamsRef.current.push(mic);
        } catch {
          toast.error("Micrófono no disponible: se grabará sin él");
        }
        // Mezcla sonido del sistema + micrófono en una sola pista
        const sources = [screen, mic].filter((s) => s?.getAudioTracks().length);
        if (sources.length) {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const dest = ctx.createMediaStreamDestination();
          sources.forEach((s) => ctx.createMediaStreamSource(s).connect(dest));
          stream = new MediaStream([...screen.getVideoTracks(), ...dest.stream.getAudioTracks()]);
        }
      } else if (id === "system" && !screen.getAudioTracks().length) {
        toast("No se compartió audio: marca “Compartir audio” en el diálogo del navegador", { icon: "🔇" });
      }

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || "video/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        releaseMedia();
        recorderRef.current = null;
        setStatus("idle");
        setMode(null);
        if (blob.size) {
          const ext = type.includes("mp4") ? "mp4" : "webm";
          setResult({ url: URL.createObjectURL(blob), size: blob.size, ext, name: `recording_${stamp()}.${ext}` });
        }
      };
      // Si el usuario pulsa "Dejar de compartir" en la barra del navegador
      screen.getVideoTracks()[0].addEventListener("ended", () => {
        if (recorder.state !== "inactive") recorder.stop();
      });

      recorder.start(1000);
      recorderRef.current = recorder;
      pauseRef.current = { total: 0, since: 0 };
      setStartedAt(Date.now());
      setResult(null);
      setMode(id);
      setStatus("recording");
    } catch (error) {
      releaseMedia();
      if (error.name !== "NotAllowedError") toast.error(error.message);
    }
  };

  const stop = () => recorderRef.current?.stop();

  const togglePause = () => {
    const r = recorderRef.current;
    if (!r) return;
    if (r.state === "recording") {
      r.pause();
      pauseRef.current.since = Date.now();
      setStatus("paused");
    } else if (r.state === "paused") {
      r.resume();
      pauseRef.current.total += Date.now() - pauseRef.current.since;
      pauseRef.current.since = 0;
      setStatus("recording");
    }
  };
  const pausedMs = () => pauseRef.current.total + (pauseRef.current.since ? Date.now() - pauseRef.current.since : 0);

  const download = () => {
    const a = document.createElement("a");
    a.href = result.url;
    a.download = result.name;
    a.click();
  };

  const busy = status !== "idle";

  return (
    <div style={{ border: `2px solid ${theme}` }} className="h-full rounded-xl overflow-hidden flex flex-col">
      <div style={{ backgroundColor: theme, color: textTheme }} className="h-14 shrink-0 items-center justify-center flex w-full">
        <div className="ft-title text-xl font-bold uppercase">Grabadora de pantalla</div>
      </div>

      {result && !busy ? (
        <div className="flex-1 min-h-0 flex flex-col gap-2 p-3" style={{ color: textTheme }}>
          <video src={result.url} controls preload="metadata" className="w-full flex-1 min-h-0 rounded-[4px] bg-black object-contain" />
          <div className="flex items-center gap-2">
            <span className="flex-1 truncate font-mono text-[11px] text-white/60">
              {result.name} · {formatBytes(result.size)}
            </span>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="flex items-center gap-1 rounded-[3px] px-2 py-1.5 font-mono text-xs text-white/70 hover:bg-white/10"
            >
              <IconTrash size={16} /> Descartar
            </button>
            <button
              type="button"
              onClick={download}
              style={{ backgroundColor: textTheme, color: theme }}
              className="flex items-center gap-1 rounded-[3px] px-3 py-1.5 text-sm font-bold hover:opacity-80"
            >
              <IconDownload size={16} /> Descargar
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 p-4 grid grid-cols-3 gap-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => start(m.id)}
                disabled={busy}
                data-active={mode === m.id}
                className="ft-tile p-3 disabled:cursor-not-allowed"
                style={busy && mode !== m.id ? { opacity: 0.35 } : undefined}
              >
                <span className="flex items-center gap-1">
                  {m.icons.map((Icon, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && <span className="text-xl opacity-60">+</span>}
                      <Icon className="h-8 w-8" stroke={1.5} />
                    </React.Fragment>
                  ))}
                </span>
                <span className="font-semibold tracking-wide text-sm">{m.title}</span>
                <span className="font-mono text-[11px] text-white/60">
                  {mode === m.id ? (status === "paused" ? "En pausa" : "● Grabando") : m.hint}
                </span>
              </button>
            ))}
          </div>

          {busy && (
            <div className="px-4 pb-4 flex items-center justify-center gap-3" style={{ color: textTheme }}>
              <span className="flex items-center gap-2 text-lg">
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-red-500 ${status === "recording" ? "shadow-[0_0_8px_#ef4444]" : "opacity-40"}`}
                />
                <Elapsed startedAt={startedAt} pausedMs={pausedMs} paused={status === "paused"} />
              </span>
              <button
                type="button"
                onClick={togglePause}
                aria-label={status === "paused" ? "Reanudar" : "Pausar"}
                style={{ outline: `1px solid ${textTheme}60` }}
                className="rounded-[3px] p-2 hover:bg-white/10"
              >
                {status === "paused" ? <IconPlayerPlay size={20} /> : <IconPlayerPause size={20} />}
              </button>
              <button
                type="button"
                onClick={stop}
                style={{ backgroundColor: theme, color: textTheme, outline: `1px solid ${textTheme}` }}
                className="px-4 py-2 rounded-[3px] flex items-center gap-2 font-bold hover:opacity-80"
              >
                <IconPlayerStop size={20} /> Detener
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
