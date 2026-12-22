// Worker de "Quitar fondo": corre el modelo de IA fuera del hilo principal
// para que la interfaz (y el resto de herramientas) no se congele.
// El modelo se descarga una sola vez y queda en la caché del navegador.
import { pipeline, RawImage, env, SamModel, AutoProcessor, Tensor } from "@huggingface/transformers";

env.allowLocalModels = false;

// Solo modelos con licencia permisiva (MIT / Apache-2.0)
const MODELS = {
  general: { id: "studioludens/birefnet-lite-512", dtype: "fp16" }, // MIT (BiRefNet lite, entrada 512 px)
  people: { id: "Xenova/modnet", dtype: "fp16" }, // Apache-2.0
};

let loaded = { key: null, pipe: null, device: null };
// Modelos que fallaron en la GPU de este equipo: van directo a WebAssembly
const gpuFailed = new Set();

async function load(key, forceWasm = false) {
  if (loaded.key === key && loaded.pipe && (!forceWasm || loaded.device === "wasm")) return loaded.pipe;
  await loaded.pipe?.dispose?.();
  loaded = { key: null, pipe: null, device: null };
  const cfg = MODELS[key];
  if (!cfg) throw new Error("Modelo desconocido");
  // WebGPU si existe (mucho más rápido); si falla, WebAssembly
  const gpu = typeof navigator !== "undefined" && navigator.gpu && !forceWasm && !gpuFailed.has(key);
  const devices = gpu ? ["webgpu", "wasm"] : ["wasm"];
  let lastError;
  for (const device of devices) {
    try {
      const pipe = await pipeline("background-removal", cfg.id, {
        device,
        dtype: cfg.dtype,
        progress_callback: (p) => {
          if (p.status === "progress" && /\.onnx$/.test(p.file || "")) {
            postMessage({ type: "progress", loaded: p.loaded, total: p.total });
          }
        },
      });
      loaded = { key, pipe, device };
      return pipe;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/* ---------- SlimSAM: elegir objetos con clics (Apache-2.0) ---------- */
const SAM_ID = "Xenova/slimsam-77-uniform";
const SAM_DTYPE = { vision_encoder: "fp16", prompt_encoder_mask_decoder: "fp16" };
let sam = { model: null, processor: null, device: null };
// Análisis de la imagen actual (se calcula una vez y sirve para cada clic)
let samImage = { key: null, inputs: null, embeddings: null };

async function loadSam(forceWasm = false) {
  if (sam.model && (!forceWasm || sam.device === "wasm")) return sam;
  await sam.model?.dispose?.();
  sam = { model: null, processor: null, device: null };
  samImage = { key: null, inputs: null, embeddings: null };
  // Progreso sumado de los dos archivos del modelo
  const files = {};
  const progress_callback = (p) => {
    if (p.status === "progress" && /\.onnx$/.test(p.file || "")) {
      files[p.file] = [p.loaded, p.total];
      const all = Object.values(files);
      postMessage({ type: "progress", loaded: all.reduce((a, f) => a + f[0], 0), total: all.reduce((a, f) => a + f[1], 0) });
    }
  };
  const gpu = typeof navigator !== "undefined" && navigator.gpu && !forceWasm && !gpuFailed.has("sam");
  let lastError;
  for (const device of gpu ? ["webgpu", "wasm"] : ["wasm"]) {
    try {
      const [model, processor] = await Promise.all([
        SamModel.from_pretrained(SAM_ID, { device, dtype: SAM_DTYPE, progress_callback }),
        AutoProcessor.from_pretrained(SAM_ID),
      ]);
      sam = { model, processor, device };
      return sam;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function samMask(data) {
  const { model, processor } = sam;
  if (samImage.key !== data.imageKey) {
    if (!data.pixels) throw new Error("need-image");
    postMessage({ id: data.id, type: "working", device: sam.device, step: "embed" });
    const image = new RawImage(new Uint8ClampedArray(data.pixels), data.width, data.height, 4).rgb();
    const inputs = await processor(image);
    const embeddings = await model.get_image_embeddings(inputs);
    samImage = { key: data.imageKey, inputs, embeddings };
  }
  postMessage({ id: data.id, type: "working", device: sam.device, step: "decode" });
  const { inputs, embeddings } = samImage;
  // Coordenadas del clic -> tamaño con el que el modelo vio la imagen
  const [oh, ow] = inputs.original_sizes[0];
  const [rh, rw] = inputs.reshaped_input_sizes[0];
  const pts = data.points.flatMap(([x, y]) => [(x * rw) / ow, (y * rh) / oh]);
  const n = data.points.length;
  const input_points = new Tensor("float32", Float32Array.from(pts), [1, 1, n, 2]);
  const input_labels = new Tensor("int64", BigInt64Array.from(data.labels.map(BigInt)), [1, 1, n]);
  const out = await model({ ...embeddings, input_points, input_labels });
  const [masks] = await processor.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes, { binarize: false });
  // Se queda con la máscara de mayor puntuación de las 3 que propone
  const scores = out.iou_scores.data;
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  const size = ow * oh;
  const logits = masks.data.subarray(best * size, (best + 1) * size);
  const alpha = new Uint8ClampedArray(size);
  for (let i = 0; i < size; i++) alpha[i] = 255 / (1 + Math.exp(-logits[i] * 2));
  return { alpha, width: ow, height: oh };
}

self.onmessage = async ({ data }) => {
  const { id } = data;
  if (data.type === "sam") {
    try {
      await loadSam();
      const t0 = performance.now();
      let res;
      try {
        res = await samMask(data);
      } catch (error) {
        if (sam.device !== "webgpu" || error?.message === "need-image") throw error;
        gpuFailed.add("sam");
        await loadSam(true);
        res = await samMask(data);
      }
      postMessage(
        { id, type: "done", mask: res.alpha.buffer, width: res.width, height: res.height, ms: Math.round(performance.now() - t0), device: sam.device },
        [res.alpha.buffer]
      );
    } catch (error) {
      postMessage({ id, type: "error", message: String(error?.message || error) });
    }
    return;
  }
  try {
    if (data.type !== "run") return;
    const pipe = await load(data.model);
    postMessage({ id, type: "working", device: loaded.device });
    const t0 = performance.now();
    const image = new RawImage(new Uint8ClampedArray(data.pixels), data.width, data.height, 4);
    let out;
    try {
      out = await pipe(image);
    } catch (error) {
      // Algunas GPU no soportan todas las operaciones del modelo: reintentar en CPU
      if (loaded.device !== "webgpu") throw error;
      gpuFailed.add(data.model);
      postMessage({ id, type: "working", device: "wasm", fallback: true });
      const cpu = await load(data.model, true);
      out = await cpu(image);
    }
    // Solo se devuelve la máscara (canal alfa); el recorte final se hace
    // a la resolución original en el hilo principal.
    const n = out.width * out.height;
    const mask = new Uint8ClampedArray(n);
    const ch = out.channels;
    for (let i = 0; i < n; i++) mask[i] = out.data[i * ch + ch - 1];
    postMessage(
      { id, type: "done", mask: mask.buffer, width: out.width, height: out.height, ms: Math.round(performance.now() - t0), device: loaded.device },
      [mask.buffer]
    );
  } catch (error) {
    postMessage({ id, type: "error", message: String(error?.message || error) });
  }
};
