// Detector de voz (Silero VAD, MIT, ~2 MB): distingue habla de música o ruido,
// algo que un detector por volumen no puede. Recibe bloques de 512 muestras a
// 16 kHz y devuelve la probabilidad de voz de cada uno, en orden.
// Un estado por flujo (micrófono y pestaña se analizan por separado).
import { AutoModel, Tensor, env } from "@huggingface/transformers";

env.allowLocalModels = false;

let model = null;
const sr = new Tensor("int64", [16000], []);
const states = new Map();
const newState = () => new Tensor("float32", new Float32Array(2 * 128), [2, 1, 128]);

const ready = AutoModel.from_pretrained("onnx-community/silero-vad", { config: { model_type: "custom" }, dtype: "fp32", device: "wasm" })
  .then((m) => {
    model = m;
    postMessage({ type: "ready" });
  })
  .catch((error) => {
    postMessage({ type: "fail", message: String(error?.message || error) });
    throw error;
  });

let chain = Promise.resolve();

self.onmessage = ({ data }) => {
  if (data.type === "reset") {
    states.delete(data.sid);
    return;
  }
  if (data.type !== "frame") return;
  chain = chain
    .then(() => ready)
    .then(async () => {
      const input = new Tensor("float32", new Float32Array(data.audio), [1, 512]);
      const { output, stateN } = await model({ input, sr, state: states.get(data.sid) || newState() });
      states.set(data.sid, stateN);
      postMessage({ type: "p", sid: data.sid, p: output.data[0] });
    })
    .catch(() => {});
};
