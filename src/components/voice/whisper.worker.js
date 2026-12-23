// Worker de "Voz a texto": Whisper (MIT) corre fuera del hilo principal.
// El modelo se descarga una sola vez y queda en la caché del navegador.
// Recibe trozos de audio de 16 kHz y devuelve su transcripción, en orden.
import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;

export const MODELS = {
  base: "onnx-community/whisper-base",
  small: "onnx-community/whisper-small",
};
// En GPU: codificador fp16 + decodificador q4; en CPU: todo en 8 bits
const DTYPE = {
  webgpu: { encoder_model: "fp16", decoder_model_merged: "q4" },
  wasm: { encoder_model: "q8", decoder_model_merged: "q8" },
};

let loaded = { key: null, pipe: null, device: null };
let loading = null;
const gpuFailed = new Set();
let queue = Promise.resolve();

async function hasF16() {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    return !!adapter?.features.has("shader-f16");
  } catch {
    return false;
  }
}

async function load(key, forceWasm = false) {
  if (loaded.key === key && loaded.pipe && (!forceWasm || loaded.device === "wasm")) return loaded;
  await loaded.pipe?.dispose?.();
  loaded = { key: null, pipe: null, device: null };
  const id = MODELS[key];
  if (!id) throw new Error("Modelo desconocido");
  const gpu = !forceWasm && !gpuFailed.has(key) && typeof navigator !== "undefined" && navigator.gpu && (await hasF16());
  const files = {};
  const progress_callback = (p) => {
    if (p.status === "progress" && /\.onnx/.test(p.file || "")) {
      files[p.file] = [p.loaded, p.total];
      const all = Object.values(files);
      postMessage({ type: "progress", loaded: all.reduce((a, f) => a + f[0], 0), total: all.reduce((a, f) => a + f[1], 0) });
    }
  };
  let lastError;
  for (const device of gpu ? ["webgpu", "wasm"] : ["wasm"]) {
    try {
      const pipe = await pipeline("automatic-speech-recognition", id, { device, dtype: DTYPE[device], progress_callback });
      // Calentamiento: la primera inferencia en GPU compila los shaders
      // (pocos tokens: con silencio Whisper puede ponerse a inventar texto largo)
      if (device === "webgpu") await pipe(new Float32Array(16000), { language: "spanish", task: "transcribe", max_new_tokens: 4 });
      loaded = { key, pipe, device };
      return loaded;
    } catch (error) {
      lastError = error;
      if (device === "webgpu") gpuFailed.add(key);
    }
  }
  throw lastError;
}

async function transcribe({ id, audio, language, model }) {
  try {
    if (loading) await loading;
    let { pipe, device } = await load(model);
    const t0 = performance.now();
    const opts = { task: "transcribe", chunk_length_s: 30, ...(language && language !== "auto" ? { language } : {}) };
    let out;
    try {
      out = await pipe(new Float32Array(audio), opts);
    } catch (error) {
      if (device !== "webgpu") throw error;
      gpuFailed.add(model);
      ({ pipe, device } = await load(model, true));
      out = await pipe(new Float32Array(audio), opts);
    }
    postMessage({ id, type: "done", text: String(out?.text || "").trim(), ms: Math.round(performance.now() - t0), device });
  } catch (error) {
    postMessage({ id, type: "error", message: String(error?.message || error) });
  }
}

self.onmessage = ({ data }) => {
  if (data.type === "load") {
    // Varias peticiones seguidas comparten la misma carga
    loading = (loading || Promise.resolve())
      .then(() => load(data.model))
      .then((l) => postMessage({ type: "ready", device: l.device, model: data.model }))
      .catch((error) => postMessage({ type: "error", message: String(error?.message || error) }))
      .finally(() => (loading = null));
    return;
  }
  // Un trozo cada vez y en orden de llegada
  if (data.type === "run") queue = queue.then(() => transcribe(data));
};
