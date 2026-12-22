"use client";
// Lector de QR con la cámara o desde una imagen. Usa BarcodeDetector si el
// navegador lo tiene y jsQR si no. Todo ocurre en el equipo.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { IconCamera, IconCameraOff, IconCopy, IconExternalLink, IconPhotoScan, IconTrash } from "@tabler/icons-react";

const SCAN_MS = 180;

// "WIFI:T:WPA;S:Mi red;P:clave;;" → { ssid, password, security }
function parseWifi(text) {
  if (!/^WIFI:/i.test(text)) return null;
  const get = (k) => text.match(new RegExp(`[;:]${k}:((?:\\\\.|[^;])*)`, "i"))?.[1]?.replace(/\\(.)/g, "$1") ?? "";
  return { ssid: get("S"), password: get("P"), security: get("T") || "nopass", hidden: /H:true/i.test(text) };
}
const isUrl = (t) => /^https?:\/\/\S+$/i.test(t.trim());

let jsqrPromise = null;
const loadJsqr = () => (jsqrPromise ||= import("jsqr").then((m) => m.default));

async function makeDetector() {
  if (typeof window !== "undefined" && "BarcodeDetector" in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes("qr_code")) {
        const d = new window.BarcodeDetector({ formats: ["qr_code"] });
        return async (source) => (await d.detect(source))[0]?.rawValue ?? null;
      }
    } catch {
      /* se usa jsQR */
    }
  }
  const jsQR = await loadJsqr();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (source) => {
    const w = source.videoWidth || source.naturalWidth || source.width;
    const h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h) return null;
    const k = Math.min(1, 900 / Math.max(w, h));
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
  };
}

export default function QrReader({ theme, textTheme, expanded }) {
  const video = useRef(null);
  const stream = useRef(null);
  const detect = useRef(null);
  const timer = useRef(0);
  const last = useRef({ text: null, t: 0 });
  const fileRef = useRef(null);
  const [on, setOn] = useState(false);
  const [cams, setCams] = useState([]);
  const [cam, setCam] = useState("");
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);

  const found = useCallback((text, source) => {
    if (!text) return false;
    const now = Date.now();
    // Evitar repetir el mismo código mientras sigue delante de la cámara
    if (last.current.text === text && now - last.current.t < 4000) {
      last.current.t = now;
      return true;
    }
    last.current = { text, t: now };
    setResults((r) => [{ id: now, text, source, at: now }, ...r.filter((x) => x.text !== text)].slice(0, 30));
    navigator.vibrate?.(60);
    toast.success("QR leído", { id: "qr-read" });
    return true;
  }, []);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setOn(false);
  }, []);

  const loop = useCallback(async () => {
    const v = video.current;
    if (!stream.current || !v) return;
    if (v.readyState >= 2 && !document.hidden) {
      try {
        found(await detect.current(v), "cámara");
      } catch {
        /* fotograma no válido */
      }
    }
    timer.current = setTimeout(loop, SCAN_MS);
  }, [found]);

  const start = useCallback(
    async (deviceId) => {
      setError(null);
      stop();
      try {
        detect.current ||= await makeDetector();
        const s = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        stream.current = s;
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
        setOn(true);
        const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        setCams(list);
        setCam(s.getVideoTracks()[0]?.getSettings().deviceId || "");
        loop();
      } catch (e) {
        setError(e?.name === "NotAllowedError" ? "Permiso de cámara denegado. Actívalo en la barra de direcciones." : e?.name === "NotFoundError" ? "No se encontró ninguna cámara." : "No se pudo abrir la cámara.");
        stop();
      }
    },
    [loop, stop],
  );

  useEffect(() => stop, [stop]);

  const readImage = async (file) => {
    if (!file?.type?.startsWith("image/")) return toast.error("Elige una imagen");
    detect.current ||= await makeDetector();
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const text = await detect.current(img);
      if (!found(text, "imagen")) toast.error("No se encontró ningún QR en la imagen");
      else last.current = { text: null, t: 0 };
    } catch {
      toast.error("No se pudo leer la imagen");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Pegar una captura con un QR
  useEffect(() => {
    const onPaste = (e) => {
      const el = document.activeElement;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA"].includes(el.tagName))) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) readImage(item.getAsFile());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copy = async (t) => {
    try {
      await navigator.clipboard.writeText(t);
      toast.success("Copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const chip = { color: textTheme, outline: `1px solid ${textTheme}40` };
  const primary = { backgroundColor: textTheme, color: theme };

  return (
    <div className={`grid min-h-0 flex-1 gap-3 p-2 ${expanded ? "grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" : "grid-cols-1 overflow-y-auto"}`} style={{ color: textTheme }}>
      <div className="flex min-h-0 flex-col gap-2">
        <div className={`relative flex items-center justify-center overflow-hidden rounded-[6px] bg-black ${expanded ? "min-h-0 flex-1" : "aspect-video"}`}>
          <video ref={video} muted playsInline className={`h-full w-full object-cover ${on ? "" : "hidden"}`} aria-label="Vista de la cámara" />
          {on && (
            // Marco guía (estático: sin animaciones infinitas)
            <span aria-hidden className="pointer-events-none absolute aspect-square w-[45%] max-w-[320px] rounded-[10px]" style={{ boxShadow: `0 0 0 9999px rgba(0,0,0,.45), inset 0 0 0 3px ${textTheme}` }} />
          )}
          {!on && (
            <div className="flex flex-col items-center gap-2 p-4 text-center font-mono text-xs opacity-70">
              <IconCamera size={32} />
              {error || "Apunta la cámara a un código QR"}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {on ? (
            <button type="button" onClick={stop} style={chip} className="flex items-center gap-1 rounded-[4px] px-3 py-1.5 font-bold">
              <IconCameraOff size={14} /> Apagar cámara
            </button>
          ) : (
            <button type="button" onClick={() => start(cam || undefined)} style={primary} className="flex items-center gap-1 rounded-[4px] px-3 py-1.5 font-bold">
              <IconCamera size={14} /> Activar cámara
            </button>
          )}
          {on && cams.length > 1 && (
            <select
              value={cam}
              onChange={(e) => {
                setCam(e.target.value);
                start(e.target.value);
              }}
              aria-label="Cámara"
              style={{ ...chip, backgroundColor: theme }}
              className="max-w-[200px] rounded-[4px] px-2 py-1.5"
            >
              {cams.map((c, i) => (
                <option key={c.deviceId} value={c.deviceId}>
                  {c.label || `Cámara ${i + 1}`}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => fileRef.current?.click()} style={chip} className="flex items-center gap-1 rounded-[4px] px-3 py-1.5">
            <IconPhotoScan size={14} /> Desde imagen
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => (readImage(e.target.files?.[0]), (e.target.value = ""))} />
          <span className="opacity-50">También puedes pegar una captura (⌘V)</span>
        </div>
      </div>

      <div className="flex min-h-0 flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="ft-section-label !mb-0">Leídos ({results.length})</span>
          {results.length > 0 && (
            <button type="button" onClick={() => setResults([])} aria-label="Borrar la lista de leídos" className="rounded p-1 opacity-60 hover:bg-white/10 hover:opacity-100">
              <IconTrash size={14} />
            </button>
          )}
        </div>
        <ul className="flex min-h-0 flex-col gap-1.5 overflow-y-auto pr-1">
          {!results.length && <li className="font-mono text-[11px] opacity-50">Aún no has leído ningún código.</li>}
          {results.map((r) => {
            const wifi = parseWifi(r.text);
            return (
              <li key={r.id} className="rounded-[4px] bg-black/40 p-2 font-mono text-xs" style={{ outline: `1px solid ${textTheme}25` }}>
                <div className="mb-1 flex justify-between text-[10px] opacity-50">
                  <span>{wifi ? "WiFi" : isUrl(r.text) ? "Enlace" : /^mailto:/i.test(r.text) ? "Correo" : /^tel:/i.test(r.text) ? "Teléfono" : "Texto"} · {r.source}</span>
                  <span>{new Date(r.at).toLocaleTimeString("es")}</span>
                </div>
                {wifi ? (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-2">
                    <dt className="opacity-60">Red</dt>
                    <dd className="break-all font-bold">{wifi.ssid}</dd>
                    <dt className="opacity-60">Clave</dt>
                    <dd className="break-all">{wifi.password || "(sin clave)"}</dd>
                    <dt className="opacity-60">Seguridad</dt>
                    <dd>{wifi.security}</dd>
                  </dl>
                ) : (
                  <p className="whitespace-pre-wrap break-all">{r.text}</p>
                )}
                <div className="mt-1.5 flex gap-1">
                  <button type="button" onClick={() => copy(wifi ? wifi.password : r.text)} style={chip} className="flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px]">
                    <IconCopy size={12} /> {wifi ? "Copiar clave" : "Copiar"}
                  </button>
                  {isUrl(r.text) && (
                    <a href={r.text} target="_blank" rel="noopener noreferrer" style={chip} className="flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px]">
                      <IconExternalLink size={12} /> Abrir
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
