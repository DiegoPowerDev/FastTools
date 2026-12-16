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

const QUALITIES = [
  { id: 30, label: "30 fps" },
  { id: 60, label: "60 fps" },
];
const DELAYS = [0, 3, 5];
const PREFS_KEY = "ft-rec-prefs";
const loadPrefs = () => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return { fps: p.fps === 60 ? 60 : 30, delay: DELAYS.includes(p.delay) ? p.delay : 0 };
  } catch {
    return { fps: 30, delay: 0 };
  }
};
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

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

function Segmented({ label, options, value, onChange, theme, textTheme }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[11px] uppercase tracking-wider text-white/50">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex rounded-[3px] p-0.5" style={{ outline: `1px solid ${textTheme}40` }}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.id)}
              style={on ? { backgroundColor: textTheme, color: theme } : undefined}
              className="rounded-[2px] px-2.5 py-1 font-mono text-xs transition-opacity hover:opacity-80"
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Recorder({ theme, textTheme }) {
  const [status, setStatus] = useState("idle"); // idle | recording | paused
  const [mode, setMode] = useState(null);
  const [takes, setTakes] = useState([]); // grabaciones de esta sesión: { id, url, size, ext, name, duration }
  const [current, setCurrent] = useState(null); // id de la toma que se está viendo
  const [prefs, setPrefs] = useState({ fps: 30, delay: 0 });
  const [countdown, setCountdown] = useState(0);
  const takesRef = useRef([]);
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
  useEffect(() => setPrefs(loadPrefs()), []);
  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);
  useEffect(() => () => takesRef.current.forEach((t) => URL.revokeObjectURL(t.url)), []);

  const updatePrefs = (patch) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  const result = takes.find((t) => t.id === current) ?? null;
  const discard = (id) => {
    setTakes((list) => {
      const t = list.find((x) => x.id === id);
      if (t) URL.revokeObjectURL(t.url);
      return list.filter((x) => x.id !== id);
    });
    if (current === id) setCurrent(null);
  };

  const start = async (id) => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return toast.error("Este navegador no permite grabar la pantalla");
    }
    const mimeType = pickMime();
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: prefs.fps } },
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

      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: prefs.fps === 60 ? 8_000_000 : 4_000_000,
      });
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
          const id = Date.now();
          const duration = Math.round((Date.now() - beganAt - pausedMs()) / 1000);
          setTakes((list) => [
            { id, url: URL.createObjectURL(blob), size: blob.size, ext, name: `grabacion_${stamp()}.${ext}`, duration },
            ...list,
          ]);
          setCurrent(id);
        }
      };
      // Si el usuario pulsa "Dejar de compartir" en la barra del navegador
      screen.getVideoTracks()[0].addEventListener("ended", () => {
        if (recorder.state !== "inactive") recorder.stop();
      });

      // Cuenta atrás opcional para colocarte antes de grabar
      setMode(id);
      for (let n = prefs.delay; n > 0; n--) {
        setCountdown(n);
        await wait(1000);
        if (screen.getVideoTracks()[0].readyState === "ended") {
          setCountdown(0);
          setMode(null);
          releaseMedia();
          return;
        }
      }
      setCountdown(0);
      const beganAt = Date.now();
      recorder.start(1000);
      recorderRef.current = recorder;
      pauseRef.current = { total: 0, since: 0 };
      setStartedAt(beganAt);
      setCurrent(null);
      setMode(id);
      setStatus("recording");
    } catch (error) {
      setCountdown(0);
      setMode(null);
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

  const saveTake = (t) => {
    const a = document.createElement("a");
    a.href = t.url;
    a.download = t.name;
    a.click();
  };
  const download = () => saveTake(result);

  const busy = status !== "idle" || countdown > 0;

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
              onClick={() => discard(result.id)}
              className="flex items-center gap-1 rounded-[3px] px-2 py-1.5 font-mono text-xs text-white/70 hover:bg-white/10"
            >
              <IconTrash size={16} /> Descartar
            </button>
            <button
              type="button"
              onClick={() => setCurrent(null)}
              style={{ outline: `1px solid ${textTheme}60` }}
              className="rounded-[3px] px-3 py-1.5 text-sm font-semibold hover:bg-white/10"
            >
              Nueva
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
          <div className="relative min-h-[150px] flex-1 p-4 grid grid-cols-3 gap-3">
            {countdown > 0 && (
              <div
                role="timer"
                aria-live="assertive"
                aria-label={`La grabación empieza en ${countdown}`}
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-black/70"
                style={{ color: textTheme }}
              >
                <span key={countdown} className="ft-rise font-mono text-7xl font-bold tabular-nums">
                  {countdown}
                </span>
                <span className="font-mono text-xs uppercase tracking-widest text-white/60">Prepárate…</span>
              </div>
            )}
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
                  {mode === m.id
                    ? countdown > 0
                      ? "Preparando…"
                      : status === "paused"
                        ? "En pausa"
                        : "● Grabando"
                    : m.hint}
                </span>
              </button>
            ))}
          </div>

          {!busy && (
            <div className="shrink-0 space-y-3 px-4 pb-4" style={{ color: textTheme }}>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <Segmented
                  label="Calidad"
                  options={QUALITIES}
                  value={prefs.fps}
                  onChange={(fps) => updatePrefs({ fps })}
                  textTheme={textTheme}
                  theme={theme}
                />
                <Segmented
                  label="Cuenta atrás"
                  options={DELAYS.map((d) => ({ id: d, label: d ? `${d} s` : "No" }))}
                  value={prefs.delay}
                  onChange={(delay) => updatePrefs({ delay })}
                  textTheme={textTheme}
                  theme={theme}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-white/50">
                  <span>Grabaciones de esta sesión · {takes.length}</span>
                  {takes.length > 0 && <span className="normal-case tracking-normal">Se borran al cerrar la página</span>}
                </div>
                {takes.length ? (
                  <ul className="max-h-[132px] space-y-1 overflow-y-auto pr-1">
                    {takes.map((t, i) => (
                      <li
                        key={t.id}
                        className="ft-rise flex items-center gap-2 rounded-[3px] bg-white/5 px-2 py-1.5"
                        style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
                      >
                        <button
                          type="button"
                          onClick={() => setCurrent(t.id)}
                          aria-label={`Ver ${t.name}`}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-80"
                        >
                          <IconPlayerPlay size={16} className="shrink-0" />
                          <span className="truncate font-mono text-xs">{t.name}</span>
                        </button>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/50">
                          {pad(Math.floor(t.duration / 60))}:{pad(t.duration % 60)} · {formatBytes(t.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => saveTake(t)}
                          aria-label={`Descargar ${t.name}`}
                          className="rounded-[3px] p-1 hover:bg-white/10"
                        >
                          <IconDownload size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => discard(t.id)}
                          aria-label={`Descartar ${t.name}`}
                          className="rounded-[3px] p-1 text-white/60 hover:bg-white/10"
                        >
                          <IconTrash size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="font-mono text-xs text-white/40">
                    Aún no hay grabaciones. Elige un modo para empezar; podrás verlas y descargarlas aquí.
                  </p>
                )}
              </div>
            </div>
          )}

          {busy && countdown === 0 && (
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
