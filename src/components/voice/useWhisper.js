"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export const WHISPER = {
  base: { label: "Rápido", hint: "Whisper base", repo: "onnx-community/whisper-base", size: { webgpu: "165 MB", wasm: "77 MB" } },
  small: { label: "Preciso", hint: "Whisper small", repo: "onnx-community/whisper-small", size: { webgpu: "410 MB", wasm: "250 MB" } },
};
const IDLE_UNLOAD_MS = 5 * 60 * 1000; // libera el modelo tras 5 min sin uso

// ¿Está ya en la caché del navegador? (para no avisar de la descarga)
async function isCached(model) {
  try {
    const c = await caches.open("transformers-cache");
    const keys = await c.keys();
    return keys.some((r) => r.url.includes(WHISPER[model].repo) && /decoder_model_merged/.test(r.url));
  } catch {
    return false;
  }
}

export function useWhisper(model) {
  const worker = useRef(null);
  const jobs = useRef(new Map());
  const nextId = useRef(0);
  const idle = useRef(null);
  const [state, setState] = useState({ status: "idle" }); // idle | download | ready | error
  const [pending, setPending] = useState(0);
  const [cached, setCached] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let alive = true;
    isCached(model).then((c) => alive && setCached(c));
    return () => {
      alive = false;
    };
  }, [model, state.status]);

  const kill = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    jobs.current.forEach((j) => j.reject(new Error("Detenido")));
    jobs.current.clear();
    setPending(0);
    setState({ status: "idle" });
  }, []);

  const scheduleUnload = useCallback(() => {
    clearTimeout(idle.current);
    idle.current = setTimeout(() => {
      if (!busyRef.current && !jobs.current.size) kill();
    }, IDLE_UNLOAD_MS);
  }, [kill]);

  const getWorker = useCallback(() => {
    if (worker.current) return worker.current;
    const w = new Worker(new URL("./whisper.worker.js", import.meta.url), { type: "module" });
    w.onmessage = ({ data }) => {
      if (data.type === "progress") setState((s) => (s.status === "ready" ? s : { status: "download", loaded: data.loaded, total: data.total }));
      else if (data.type === "ready") setState({ status: "ready", device: data.device });
      else if (data.type === "done" || data.type === "error") {
        const job = jobs.current.get(data.id);
        if (data.type === "done") setState((s) => (s.status === "ready" ? { ...s, device: data.device } : { status: "ready", device: data.device }));
        if (!job) {
          if (data.type === "error" && data.id === undefined) setState({ status: "error", message: data.message });
          return;
        }
        jobs.current.delete(data.id);
        setPending(jobs.current.size);
        if (data.type === "done") job.resolve(data.text);
        else job.reject(new Error(data.message));
        scheduleUnload();
      }
    };
    w.onerror = (e) => {
      setState({ status: "error", message: e.message || "Error del proceso" });
      worker.current = null;
    };
    worker.current = w;
    return w;
  }, [scheduleUnload]);

  // Cargar (o descargar) el modelo antes de empezar a hablar
  const load = useCallback(() => {
    clearTimeout(idle.current);
    setState((s) => (s.status === "ready" ? s : { status: "download", loaded: 0, total: 0 }));
    getWorker().postMessage({ type: "load", model });
  }, [getWorker, model]);

  const transcribe = useCallback(
    (audio, language) =>
      new Promise((resolve, reject) => {
        clearTimeout(idle.current);
        const id = ++nextId.current;
        jobs.current.set(id, { resolve, reject });
        setPending(jobs.current.size);
        getWorker().postMessage({ type: "run", id, audio: audio.buffer, language, model }, [audio.buffer]);
      }),
    [getWorker, model],
  );

  // Cambiar de modelo: el siguiente uso carga el nuevo
  useEffect(() => () => kill(), [model, kill]);
  useEffect(() => () => clearTimeout(idle.current), []);

  const setBusy = useCallback(
    (b) => {
      busyRef.current = b;
      if (!b) scheduleUnload();
    },
    [scheduleUnload],
  );

  return { state, pending, cached, load, transcribe, setBusy, stop: kill };
}
