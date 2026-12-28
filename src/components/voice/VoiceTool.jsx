"use client";
// Voz a texto:
// - Dictar: hablas y se escribe. Whisper en tu equipo (privado) o la voz del
//   navegador (al instante, pero el audio pasa por el servicio del navegador).
// - Reunión: transcribe una pestaña (p. ej. Google Meet) y tu micrófono por
//   separado ("Reunión" / "Tú"), con marcas de tiempo.
// El texto se guarda como nota o se descarga. El audio nunca se guarda.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCopy,
  IconDeviceFloppy,
  IconDownload,
  IconLoader2,
  IconMicrophone,
  IconPlayerStopFilled,
  IconScreenShare,
  IconTrash,
} from "@tabler/icons-react";
import styles from "../style.module.css";
import { useIsMobile } from "@/hooks/useIsMobile";
import { isFilled } from "../block/notesShared";
import { cleanText, fmtClock, preloadVad, startCapture } from "./capture";
import { WHISPER, useWhisper } from "./useWhisper";

const PREFS_KEY = "ft-voice-prefs";
const DRAFT_KEY = "ft-voice-draft";
const MEETING_KEY = "ft-voice-meeting";
const SAVED_KEY = "ft-voice-saved";
const LANGS = {
  es: { label: "Español", whisper: "spanish", browser: "es-ES" },
  en: { label: "Inglés", whisper: "english", browser: "en-US" },
  auto: { label: "Detectar", whisper: "auto", browser: null },
};
const DEFAULT_PREFS = { engine: "whisper", model: "base", lang: "es", mic: true };
const MAX_NOTE_CHARS = 300_000; // las notas de la cuenta viven en un único documento

const read = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const heavy = (on) => window.dispatchEvent(new CustomEvent("ft:heavy-task", { detail: on }));
const SpeechRec = () => (typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const fmtMB = (n) => `${Math.round(n / 1048576)} MB`;
const dateLabel = (ms) => new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

// Une un trozo nuevo al texto (espacio o salto según corresponda)
const join = (text, piece) => {
  if (!piece) return text;
  if (!text) return piece.replace(/^\s+/, "");
  if (/\n$/.test(text) || /^\n/.test(piece)) return text + piece;
  return `${text} ${piece.replace(/^\s+/, "")}`;
};

// Comandos de voz para la voz del navegador (Whisper ya puntúa solo)
const COMMANDS = [
  [/\s*\b(punto y aparte|nuevo p[aá]rrafo)\b\s*/gi, ".\n\n"],
  [/\s*\b(nueva l[ií]nea|salto de l[ií]nea)\b\s*/gi, "\n"],
  [/\s*\bpunto y coma\b/gi, ";"],
  [/\s*\bdos puntos\b/gi, ":"],
  [/\s*\bpunto\b/gi, "."],
  [/\s*\bcoma\b/gi, ","],
  [/\s*\bsigno de interrogaci[oó]n\b/gi, "?"],
];
const applyCommands = (t) => {
  let out = t;
  for (const [re, rep] of COMMANDS) out = out.replace(re, rep);
  // Mayúscula tras punto o salto de línea
  return out.replace(/([.?!]\s+|\n)([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase());
};

// Cronómetro aislado: solo este texto se actualiza cada segundo
function Elapsed({ since }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono tabular-nums">{fmtClock((Date.now() - since) / 1000)}</span>;
}

// Nivel del micrófono: mueve solo el transform de una barra (sin re-render)
function Meter({ levelRef, color }) {
  return (
    <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
      <span ref={levelRef} className="absolute inset-y-0 left-0 w-full origin-left rounded-full transition-transform duration-75" style={{ backgroundColor: color, transform: "scaleX(0)" }} />
    </span>
  );
}

export default function VoiceTool({ theme, textTheme, expanded: expandedProp = false, onToggleExpand, notes = [], setNotes, noteFolders, setNoteFolders }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [mode, setMode] = useState("dictate");
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [live, setLive] = useState({}); // texto provisional por canal: { dictate | Tú | Reunión: { seg, t, text } }
  const doneSeg = useRef({}); // último fragmento final de cada canal (descarta parciales viejas)
  const [meeting, setMeeting] = useState({ title: "", startedAt: 0, duration: 0, entries: [] });
  const [active, setActive] = useState(null); // null | { kind: "dictate" | "meeting", since }
  const [title, setTitle] = useState("");
  const [saved, setSaved] = useState({ dictate: null, meeting: null }); // texto que ya se guardó como nota
  const whisper = useWhisper(prefs.model);
  const session = useRef(null); // { captures, streams, rec }
  const micLevel = useRef(null);
  const tabLevel = useRef(null);
  const listRef = useRef(null);
  const canMeeting = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  const browserVoice = !!SpeechRec();

  // Preferencias y borradores del navegador (no son datos de la cuenta)
  useEffect(() => {
    const p = read(PREFS_KEY, {});
    setPrefs({
      engine: p.engine === "browser" && SpeechRec() ? "browser" : "whisper",
      model: WHISPER[p.model] ? p.model : "base",
      lang: LANGS[p.lang] ? p.lang : "es",
      mic: p.mic !== false,
    });
    setText(String(read(DRAFT_KEY, "") || ""));
    const sv = read(SAVED_KEY, {});
    setSaved({ dictate: typeof sv.dictate === "string" ? sv.dictate : null, meeting: typeof sv.meeting === "string" ? sv.meeting : null });
    const m = read(MEETING_KEY, null);
    if (m && Array.isArray(m.entries)) setMeeting({ title: String(m.title || ""), startedAt: Number(m.startedAt) || 0, duration: Number(m.duration) || 0, entries: m.entries.filter((e) => e && typeof e.text === "string") });
  }, []);
  useEffect(() => {
    const t = setTimeout(() => write(DRAFT_KEY, text), 400);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    const t = setTimeout(() => write(MEETING_KEY, meeting), 400);
    return () => clearTimeout(t);
  }, [meeting]);
  const updatePrefs = (patch) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      write(PREFS_KEY, next);
      return next;
    });

  const setLevel = (ref) => (v) => {
    if (ref.current) ref.current.style.transform = `scaleX(${v})`;
  };

  /* ---------- parar ---------- */
  const stop = useCallback(async () => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    if (s.rec) {
      s.rec.onend = null;
      try {
        s.rec.stop();
      } catch {}
    }
    await Promise.all((s.captures || []).map((c) => c.stop()));
    s.streams?.forEach((st) => st.getTracks().forEach((t) => t.stop()));
    if (s.kind === "meeting") setMeeting((m) => ({ ...m, duration: Math.round((Date.now() - m.startedAt) / 1000) }));
    setInterim("");
    setLive({});
    setActive(null);
    whisper.setBusy(false);
    heavy(false);
    [micLevel, tabLevel].forEach((r) => r.current && (r.current.style.transform = "scaleX(0)"));
  }, [whisper]);

  useEffect(() => () => void stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Aviso al cerrar la pestaña con algo en marcha
  useEffect(() => {
    if (!active) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  const lang = LANGS[prefs.lang];
  // Cada canal recibe frases completas (texto final) y, mientras se habla,
  // trozos de la frase en curso (texto provisional que se ve en gris)
  const listen = (key, onFinal) => {
    doneSeg.current[key] = -1;
    const dropLive = (seg) =>
      setLive((l) => {
        if (!l[key] || l[key].seg > seg) return l;
        const { [key]: _, ...rest } = l;
        return rest;
      });
    return {
      onSegment: (audio, start, seg) =>
        whisper
          .transcribe(audio, lang.whisper)
          .then((t) => {
            doneSeg.current[key] = Math.max(doneSeg.current[key], seg);
            dropLive(seg);
            const text = cleanText(t);
            if (text) onFinal(text, start, seg);
          })
          .catch((e) => e.message !== "Detenido" && toast.error("No se pudo transcribir un fragmento", { id: "voice-err" })),
      onPartial: (getAudio, start, seg) =>
        whisper
          .transcribe(getAudio, lang.whisper, { partial: true })
          .then((t) => {
            if (t == null || doneSeg.current[key] >= seg) return;
            const text = cleanText(t);
            if (text) setLive((l) => ({ ...l, [key]: { seg, t: Math.max(0, Math.round(start)), text } }));
          })
          .catch(() => {}),
    };
  };

  /* ---------- dictar ---------- */
  const startDictation = async () => {
    if (prefs.engine === "browser") return startBrowserVoice();
    let mic;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      return toast.error(e?.name === "NotAllowedError" ? "Permiso de micrófono denegado" : "No se encontró un micrófono");
    }
    whisper.load();
    whisper.setBusy(true);
    const ch = listen("dictate", (t) => setText((x) => join(x, t)));
    const capture = await startCapture(mic, ch.onSegment, { onPartial: ch.onPartial, onLevel: setLevel(micLevel), silenceMs: 500 });
    session.current = { kind: "dictate", captures: [capture], streams: [mic] };
    setActive({ kind: "dictate", since: Date.now() });
    heavy(true);
  };

  const startBrowserVoice = () => {
    const Rec = SpeechRec();
    if (!Rec) return toast.error("Este navegador no tiene reconocimiento de voz");
    const rec = new Rec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang.browser || navigator.language || "es-ES";
    rec.onresult = (e) => {
      let partial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const piece = applyCommands(r[0].transcript.trim());
          setText((x) => join(x, piece));
        } else partial += r[0].transcript;
      }
      setInterim(partial);
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      toast.error(e.error === "not-allowed" ? "Permiso de micrófono denegado" : e.error === "network" ? "La voz del navegador necesita conexión" : "Error de reconocimiento de voz", { id: "voice-err" });
      if (e.error === "not-allowed" || e.error === "network") stop();
    };
    // El navegador corta tras un rato de silencio: se reanuda solo
    rec.onend = () => {
      if (session.current?.rec === rec) {
        try {
          rec.start();
        } catch {}
      }
    };
    try {
      rec.start();
    } catch {
      return toast.error("No se pudo iniciar el reconocimiento de voz");
    }
    session.current = { kind: "dictate", rec };
    setActive({ kind: "dictate", since: Date.now() });
  };

  /* ---------- reunión ---------- */
  const startMeeting = async () => {
    // El modelo carga mientras se elige la pestaña
    whisper.load();
    preloadVad();
    let screen;
    try {
      screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1 },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        selfBrowserSurface: "exclude",
        preferCurrentTab: false,
        systemAudio: "include",
      });
    } catch (e) {
      if (e?.name !== "NotAllowedError") toast.error("No se pudo compartir la pestaña");
      return;
    }
    if (!screen.getAudioTracks().length) {
      screen.getTracks().forEach((t) => t.stop());
      return toast.error("No se compartió audio: elige la pestaña de Meet y marca «Compartir audio de la pestaña»", { duration: 6000 });
    }
    let mic = null;
    if (prefs.mic) {
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch {
        toast("Micrófono no disponible: solo se transcribirá la reunión", { icon: "🎙️" });
      }
    }
    whisper.load();
    whisper.setBusy(true);
    const t0 = performance.now();
    const startedAt = Date.now();
    const channel = (who, stream, levelRef) => {
      const ch = listen(who, (text, start) =>
        // Los dos canales llegan intercalados: se insertan en orden de tiempo
        setMeeting((m) => {
          const entries = [...m.entries, { id: `${who}-${start}-${Math.random().toString(36).slice(2, 6)}`, t: Math.max(0, Math.round(start)), who, text }].sort((a, b) => a.t - b.t);
          return { ...m, entries };
        }),
      );
      return startCapture(stream, ch.onSegment, { onPartial: ch.onPartial, onLevel: setLevel(levelRef), silenceMs: 600, t0 });
    };
    const captures = [await channel("Reunión", new MediaStream(screen.getAudioTracks()), tabLevel)];
    if (mic) captures.push(await channel("Tú", mic, micLevel));
    // "Dejar de compartir" en la barra del navegador termina la sesión
    screen.getVideoTracks()[0]?.addEventListener("ended", () => stop());
    screen.getAudioTracks()[0]?.addEventListener("ended", () => stop());
    session.current = { kind: "meeting", captures, streams: [screen, mic].filter(Boolean) };
    // Si la anterior ya se guardó, empieza una reunión nueva; si no, continúa
    const fresh = !meeting.entries.length || saved.meeting === meetingMarkdown();
    setMeeting((m) => (fresh ? { title: `Reunión ${dateLabel(startedAt)}`, startedAt, duration: 0, entries: [] } : { ...m, duration: 0 }));
    setActive({ kind: "meeting", since: startedAt });
    heavy(true);
  };

  // La lista sigue al último texto mientras se graba
  useEffect(() => {
    if (active?.kind === "meeting" && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [meeting.entries.length, live, active]);

  /* ---------- salida ---------- */
  const meetingMarkdown = () => {
    const head = `**Fecha:** ${meeting.startedAt ? dateLabel(meeting.startedAt) : "—"}${meeting.duration ? ` · **Duración:** ${fmtClock(meeting.duration)}` : ""}\n\n`;
    return head + meeting.entries.map((e) => `**[${fmtClock(e.t)}] ${e.who}:** ${e.text}`).join("\n\n");
  };
  const output = () =>
    mode === "dictate"
      ? { title: title.trim() || text.split("\n")[0].slice(0, 60).trim() || `Dictado ${dateLabel(Date.now())}`, body: text, folder: "" }
      : { title: meeting.title.trim() || `Reunión ${dateLabel(meeting.startedAt || Date.now())}`, body: meetingMarkdown(), folder: "Reuniones" };
  const empty = mode === "dictate" ? !text.trim() : !meeting.entries.length;
  const isSaved = !empty && saved[mode] === output().body;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(output().body);
      toast.success("Copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };
  const download = () => {
    const o = output();
    const blob = new Blob([`# ${o.title}\n\n${o.body}\n`], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${o.title.replace(/[^\wáéíóúñü -]+/gi, "").trim().replace(/\s+/g, "_") || "transcripcion"}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const saveNote = () => {
    if (!setNotes) return;
    const o = output();
    if (o.body.length > MAX_NOTE_CHARS) return toast.error("Es demasiado largo para una nota: descárgalo como archivo");
    // Solo se usa un espacio vacío: nunca se sobrescribe una nota existente
    const i = notes.findIndex((n) => !isFilled(n));
    if (i === -1) return toast.error(`Los ${notes.length} espacios de notas están ocupados`);
    if (o.folder && !(noteFolders || []).includes(o.folder)) setNoteFolders?.([...(noteFolders || []), o.folder]);
    setNotes(i, o.title.slice(0, 120), o.body, "", "", { folder: o.folder });
    setSaved((x) => {
      const next = { ...x, [mode]: o.body };
      write(SAVED_KEY, next);
      return next;
    });
    toast.success(o.folder ? `Guardada en Notas › ${o.folder}` : "Guardada en Notas");
  };
  const clear = () => {
    if (mode === "dictate") {
      setText("");
      setTitle("");
    } else setMeeting({ title: "", startedAt: 0, duration: 0, entries: [] });
  };

  /* ---------- UI ---------- */
  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  const label = "font-mono text-[10px] uppercase tracking-widest opacity-60";
  const st = whisper.state;
  const usingWhisper = mode === "meeting" || prefs.engine === "whisper";
  const device = st.device || (typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm");
  const pct = st.total ? Math.round((st.loaded / st.total) * 100) : 0;
  const recording = !!active;

  const modelStatus = usingWhisper && (
    <p className="font-mono text-[10px] opacity-70" role="status" aria-live="polite">
      {st.status === "download" && (whisper.cached || (st.total && st.loaded >= st.total)) ? (
        <>Preparando el modelo…</>
      ) : st.status === "download" ? (
        <>Descargando modelo {st.total ? `${pct}% · ${fmtMB(st.loaded)} de ${fmtMB(st.total)}` : "…"} (solo la primera vez)</>
      ) : st.status === "ready" ? (
        <>Modelo listo · {st.device === "webgpu" ? "GPU" : "CPU"} · en tu equipo</>
      ) : st.status === "error" ? (
        <span className="text-ft-danger">No se pudo cargar el modelo: {st.message}</span>
      ) : whisper.cached ? (
        <>Modelo descargado · se procesa en tu equipo</>
      ) : (
        <>La primera vez se descarga el modelo ({WHISPER[prefs.model].size[device]}) · luego funciona sin conexión</>
      )}
      {whisper.pending > 0 && <> · transcribiendo {whisper.pending}…</>}
    </p>
  );

  const settings = (
    <div className="flex flex-col gap-2 font-mono text-[11px]">
      {mode === "dictate" && browserVoice && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-14 opacity-60">Motor</span>
          {[
            ["whisper", "En tu equipo", "Whisper: privado, nada sale de tu equipo"],
            ["browser", "Navegador", "Al instante y con comandos («punto», «nueva línea»…), pero el audio pasa por el servicio del navegador"],
          ].map(([v, l, h]) => (
            <button key={v} type="button" title={h} disabled={recording} onClick={() => updatePrefs({ engine: v })} style={chip(prefs.engine === v)} className="rounded-[3px] px-2 py-0.5 disabled:opacity-50">
              {l}
            </button>
          ))}
        </div>
      )}
      {usingWhisper && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-14 opacity-60">Modelo</span>
          {Object.entries(WHISPER).map(([k, m]) => (
            <button key={k} type="button" title={`${m.hint} · ${m.size[device]}`} disabled={recording} onClick={() => updatePrefs({ model: k })} style={chip(prefs.model === k)} className="rounded-[3px] px-2 py-0.5 disabled:opacity-50">
              {m.label} <span className="opacity-60">{m.size[device]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-14 opacity-60">Idioma</span>
        {Object.entries(LANGS).map(([k, l]) => (
          <button key={k} type="button" disabled={recording} onClick={() => updatePrefs({ lang: k })} style={chip(prefs.lang === k)} className="rounded-[3px] px-2 py-0.5 disabled:opacity-50">
            {l.label}
          </button>
        ))}
      </div>
      {mode === "meeting" && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={prefs.mic} disabled={recording} onChange={(e) => updatePrefs({ mic: e.target.checked })} style={{ accentColor: textTheme }} />
          Transcribir también mi micrófono (aparece como «Tú»)
        </label>
      )}
      {modelStatus}
    </div>
  );

  // Al acercarse al botón se prepara el modelo (si ya está descargado), para
  // que la primera frase no espere a que cargue
  const warmUp = () => {
    if (recording || !whisper.cached || (mode === "dictate" && prefs.engine === "browser")) return;
    whisper.load();
    preloadVad();
  };

  const startBtn = (
    <button
      type="button"
      onClick={() => (recording ? stop() : mode === "dictate" ? startDictation() : startMeeting())}
      onPointerEnter={warmUp}
      onFocus={warmUp}
      disabled={!recording && mode === "meeting" && !canMeeting}
      aria-label={recording ? "Detener" : mode === "dictate" ? "Empezar a dictar" : "Transcribir una pestaña"}
      style={recording ? { border: `2px solid ${textTheme}`, color: textTheme } : { backgroundColor: textTheme, color: theme }}
      className={`${recording ? "" : "ft-grad "}flex h-11 items-center justify-center gap-2 rounded-[4px] px-4 text-sm font-bold transition-transform active:scale-95 disabled:opacity-40`}
    >
      {recording ? <IconPlayerStopFilled size={18} /> : mode === "dictate" ? <IconMicrophone size={18} /> : <IconScreenShare size={18} />}
      {recording ? "Detener" : mode === "dictate" ? "Dictar" : "Transcribir pestaña"}
      {recording && (
        <span className="ml-1 opacity-80">
          <Elapsed since={active.since} />
        </span>
      )}
    </button>
  );

  const actions = (
    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
      {setNotes && (
        <button type="button" onClick={saveNote} disabled={empty || recording || isSaved} style={chip(true)} className="flex items-center gap-1 rounded-[3px] px-2.5 py-1.5 font-bold disabled:opacity-40">
          <IconDeviceFloppy size={14} /> {isSaved ? "Guardada en Notas" : "Guardar como nota"}
        </button>
      )}
      <button type="button" onClick={copy} disabled={empty} style={chip(false)} className="flex items-center gap-1 rounded-[3px] px-2 py-1.5 disabled:opacity-40">
        <IconCopy size={14} /> Copiar
      </button>
      <button type="button" onClick={download} disabled={empty} style={chip(false)} className="flex items-center gap-1 rounded-[3px] px-2 py-1.5 disabled:opacity-40">
        <IconDownload size={14} /> .md
      </button>
      <button type="button" onClick={clear} disabled={empty || recording} aria-label="Vaciar" title="Vaciar" className="ml-auto rounded-[3px] p-1.5 opacity-70 hover:bg-white/10 hover:opacity-100 disabled:opacity-30">
        <IconTrash size={14} />
      </button>
    </div>
  );

  const dictateView = (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Título (opcional)"
          aria-label="Título de la nota"
          style={{ color: textTheme, outline: `1px solid ${textTheme}30` }}
          className="h-8 rounded-[4px] bg-black/40 px-2 font-display text-sm font-semibold placeholder:opacity-40"
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Texto dictado"
          spellCheck
          placeholder={recording ? "Habla con normalidad: el texto aparece mientras hablas…" : "Pulsa «Dictar» y habla. Puedes editar el texto cuando quieras."}
          style={{ color: "var(--ft-ink)", "--theme": textTheme }}
          className={`min-h-[140px] flex-1 resize-none rounded-[4px] bg-black/40 p-3 leading-relaxed outline-none placeholder:opacity-40 focus:shadow-[0_0_0_1px_var(--ft-text)] ${expanded ? "text-lg" : "text-sm"} ${styles.scrollContainer}`}
        />
        {(interim || live.dictate) && <p className="line-clamp-3 font-mono text-xs italic opacity-60">{interim || live.dictate.text}…</p>}
        <div className="flex justify-between font-mono text-[10px] opacity-60">
          <span>{text.trim() ? text.trim().split(/\s+/).length : 0} palabras</span>
          {prefs.engine === "browser" && <span>Di «punto», «coma», «nueva línea» o «punto y aparte»</span>}
        </div>
      </div>
    </>
  );

  // Frases en curso (provisionales), al final de la lista
  const liveEntries = ["Reunión", "Tú"]
    .filter((k) => live[k])
    .map((k) => ({ id: `live-${k}`, who: k, t: live[k].t, text: live[k].text, live: true }))
    .sort((a, b) => a.t - b.t);

  const meetingView = (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {(recording || meeting.entries.length > 0) && (
        <input
          value={meeting.title}
          onChange={(e) => setMeeting((m) => ({ ...m, title: e.target.value }))}
          aria-label="Título de la reunión"
          style={{ color: textTheme, outline: `1px solid ${textTheme}30` }}
          className="h-8 rounded-[4px] bg-black/40 px-2 font-display text-sm font-semibold"
        />
      )}
      <ol ref={listRef} style={{ "--theme": textTheme }} className={`flex min-h-[140px] flex-1 flex-col gap-2 overflow-y-auto rounded-[4px] bg-black/40 p-3 ${styles.scrollContainer}`} aria-live="polite">
        {!meeting.entries.length && !liveEntries.length && <li className="m-auto font-mono text-xs opacity-50">{recording ? "Escuchando…" : canMeeting ? "Aquí aparecerá la transcripción" : "Este navegador no permite compartir pestañas"}</li>}
        {[...meeting.entries, ...liveEntries].map((e) => (
          <li key={e.id} className={`flex gap-2 ${expanded ? "text-base" : "text-sm"} ${e.live ? "italic opacity-60" : ""}`}>
            <span className="w-12 shrink-0 pt-0.5 text-right font-mono text-[10px] opacity-50">{fmtClock(e.t)}</span>
            <span className="min-w-0">
              <span className="mr-1.5 rounded-[3px] px-1.5 py-px font-mono text-[10px] font-bold uppercase" style={e.who === "Tú" ? { backgroundColor: textTheme, color: theme } : { outline: "1px solid var(--ft-accent-2)", color: "var(--ft-accent-2)" }}>
                {e.who}
              </span>
              <span className="leading-relaxed text-ft-ink/90">{e.text}</span>
            </span>
          </li>
        ))}
      </ol>
      {recording && (
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1 font-mono text-[10px]">
          <span className="opacity-60">Reunión</span>
          <Meter levelRef={tabLevel} color={textTheme} />
          {prefs.mic && <span className="opacity-60">Tú</span>}
          {prefs.mic && <Meter levelRef={micLevel} color={textTheme} />}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ border: `2px solid ${theme}`, color: textTheme, backgroundColor: `${theme}90` }} className="flex h-full flex-col overflow-hidden rounded-xl">
      {recording && <span data-ft-unsaved hidden />}
      <div style={{ backgroundColor: theme }} className="relative flex h-14 shrink-0 items-center justify-center px-2">
        <div className="ft-title text-xl font-bold uppercase">Voz a texto</div>
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar: texto grande y opciones al lado"}
            className="absolute right-2 hidden rounded p-2 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>

      <div className="flex shrink-0 gap-1 px-3 pt-3" role="tablist" aria-label="Modo">
        {[
          ["dictate", "Dictar"],
          ["meeting", "Reunión"],
        ].map(([id, l]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} disabled={recording && mode !== id} onClick={() => setMode(id)} style={chip(mode === id)} className="rounded-[3px] px-2.5 py-1 font-mono text-[11px] font-bold uppercase disabled:opacity-40">
            {l}
          </button>
        ))}
        {recording && whisper.pending > 0 && (
          <span className="ml-auto flex items-center gap-1 font-mono text-[10px] opacity-70">
            <IconLoader2 size={12} className="animate-spin" /> transcribiendo
          </span>
        )}
      </div>

      <div className={`grid min-h-0 flex-1 gap-3 p-3 ${expanded ? "grid-cols-[minmax(0,1fr)_320px]" : "grid-cols-1 overflow-y-auto"}`}>
        <div className="flex min-h-0 flex-col gap-2">
          {mode === "dictate" ? dictateView : meetingView}
          {!expanded && (
            <>
              <div className="flex items-center gap-2">
                {startBtn}
                {recording && mode === "dictate" && prefs.engine === "whisper" && <Meter levelRef={micLevel} color={textTheme} />}
              </div>
              {actions}
            </>
          )}
        </div>
        {expanded ? (
          <div className={`flex min-h-0 flex-col gap-3 overflow-y-auto border-l border-white/10 pl-3 ${styles.scrollContainer}`} style={{ "--theme": textTheme }}>
            {startBtn}
            {recording && mode === "dictate" && prefs.engine === "whisper" && <Meter levelRef={micLevel} color={textTheme} />}
            <span className={label}>Opciones</span>
            {settings}
            <span className={label}>Guardar</span>
            {actions}
            <p className="mt-auto font-mono text-[10px] leading-relaxed opacity-50">
              El audio no se guarda en ningún sitio: solo el texto, cuando tú lo decides.
            </p>
          </div>
        ) : recording ? (
          modelStatus
        ) : (
          settings
        )}
      </div>
    </div>
  );
}
