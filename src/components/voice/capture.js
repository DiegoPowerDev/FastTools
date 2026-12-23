// Captura de audio para Whisper: pasa un MediaStream a mono 16 kHz y lo corta
// en frases. Las pausas las detecta Silero VAD (vad.worker.js), que separa la
// voz de la música y del ruido; si no carga, se usa un detector por volumen.
// Mientras se habla avisa cada medio segundo (onPartial) para mostrar texto en vivo.
const TARGET = 16000;
const FRAME = 512; // 32 ms: el tamaño que usa Silero a 16 kHz
const FRAME_SEC = FRAME / TARGET;

// El AudioWorklet solo reenvía los bloques de audio al hilo principal
const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0];
    if (ch && ch[0]) {
      if (ch.length > 1) {
        const m = new Float32Array(ch[0].length);
        for (let c = 0; c < ch.length; c++) for (let i = 0; i < m.length; i++) m[i] += ch[c][i] / ch.length;
        this.port.postMessage(m, [m.buffer]);
      } else this.port.postMessage(ch[0].slice(0));
    }
    return true;
  }
}
registerProcessor("ft-tap", Tap);
`;
let workletUrl = null;

/* ---------- detector de voz compartido (un worker para todos los flujos) ---------- */
let vad = null; // { worker, ready, failed }
const vadListeners = new Map(); // sid -> { onP, onFail }
let nextSid = 0;

function vadFail() {
  if (!vad) return;
  vad.failed = true;
  vad.worker?.terminate();
  vad.worker = null;
  vadListeners.forEach((l) => l.onFail());
}
function getVad() {
  if (vad) return vad;
  vad = { worker: null, ready: false, failed: false };
  try {
    const w = new Worker(new URL("./vad.worker.js", import.meta.url), { type: "module" });
    w.onmessage = ({ data }) => {
      if (data.type === "p") vadListeners.get(data.sid)?.onP(data.p);
      else if (data.type === "ready") vad.ready = true;
      else if (data.type === "fail") vadFail();
    };
    w.onerror = vadFail;
    vad.worker = w;
  } catch {
    vad.failed = true;
  }
  return vad;
}
// Se puede llamar antes de empezar para que el detector esté listo
export const preloadVad = () => void getVad();
function releaseVad() {
  if (vadListeners.size || !vad) return;
  vad.worker?.terminate();
  vad = null;
}

const concat = (chunks) => {
  const out = new Float32Array(chunks.reduce((a, c) => a + c.length, 0));
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
};

/**
 * @param {MediaStream} stream
 * @param {(audio: Float32Array, startSec: number, segId: number) => void} onSegment
 * @param {{ onLevel?: (v:number)=>void, onPartial?: (getAudio: () => Float32Array, startSec: number, segId: number) => void, silenceMs?: number, maxSec?: number, t0?: number }} opts
 */
export async function startCapture(stream, onSegment, { onLevel, onPartial, silenceMs = 500, maxSec = 15, t0 = performance.now() } = {}) {
  // A 16 kHz el navegador remuestrea con filtro (mejor que a mano); si no se
  // puede, se usa la frecuencia del equipo y un remuestreo lineal
  let ctx = null;
  let source = null;
  try {
    ctx = new AudioContext({ sampleRate: TARGET });
    source = ctx.createMediaStreamSource(stream);
  } catch {
    await ctx?.close().catch(() => {});
    ctx = new AudioContext();
    source = ctx.createMediaStreamSource(stream);
  }
  // Puede nacer suspendido (política de reproducción automática)
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  workletUrl ||= URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
  await ctx.audioWorklet.addModule(workletUrl);
  const node = new AudioWorkletNode(ctx, "ft-tap");
  // Salida en silencio: el nodo tiene que estar conectado para procesar
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(node).connect(mute).connect(ctx.destination);

  const ratio = ctx.sampleRate / TARGET;
  let carry = new Float32Array(0);
  let resamplePos = 0;
  let frame = new Float32Array(FRAME);
  let fill = 0;

  // Umbrales de Silero: empezar con seguridad, seguir aunque baje un poco
  const START = 0.5;
  const KEEP = 0.3;
  let noise = 0.004; // nivel de fondo (detector por volumen)
  let speaking = false;
  let silentFrames = 0;
  let speechFrames = 0;
  let sincePartial = 0;
  let chunks = [];
  let probs = [];
  let segStart = 0;
  let segId = 0;
  let framesIn = 0; // reloj del audio (no del procesado)
  const preroll = [];
  const PREROLL = 10; // ~320 ms antes de la voz
  const silenceFrames = Math.round(silenceMs / 1000 / FRAME_SEC);
  const maxFrames = Math.round(maxSec / FRAME_SEC);
  const minSpeech = 10; // ~320 ms de voz como mínimo
  const PARTIAL_EVERY = 16; // ~0,5 s
  let lastLevel = 0;
  const startOffset = (performance.now() - t0) / 1000;

  const emit = (list, start) => {
    onSegment(concat(list), start, segId);
    segId++;
  };
  const reset = () => {
    chunks = [];
    probs = [];
    speaking = false;
    silentFrames = 0;
    speechFrames = 0;
    sincePartial = 0;
  };
  const flush = () => {
    if (speechFrames >= minSpeech) emit(chunks, segStart);
    reset();
  };

  // Decide frame a frame; p = probabilidad de voz (0–1)
  const step = (f, p, index) => {
    const voice = speaking ? p >= KEEP : p > START;
    if (!speaking) {
      preroll.push(f);
      if (preroll.length > PREROLL) preroll.shift();
      if (voice) {
        speaking = true;
        segStart = startOffset + (index + 1 - preroll.length) * FRAME_SEC;
        chunks = [...preroll];
        probs = preroll.map(() => 0);
        probs[probs.length - 1] = p;
        preroll.length = 0;
        speechFrames = 1;
      }
      return;
    }
    chunks.push(f);
    probs.push(p);
    if (voice) {
      speechFrames++;
      silentFrames = 0;
    } else silentFrames++;
    if (silentFrames >= silenceFrames) return flush();
    if (chunks.length >= maxFrames) {
      // Frase muy larga: se corta en el punto más "silencioso" de los últimos 3 s
      const from = Math.max(1, chunks.length - Math.round(3 / FRAME_SEC));
      let cut = chunks.length - 1;
      for (let i = from; i < chunks.length; i++) if (probs[i] < probs[cut]) cut = i;
      const head = chunks.slice(0, cut);
      const rest = chunks.slice(cut);
      const restProbs = probs.slice(cut);
      emit(head, segStart);
      segStart += cut * FRAME_SEC;
      chunks = rest;
      probs = restProbs;
      speechFrames = rest.length;
      silentFrames = 0;
      sincePartial = 0;
      return;
    }
    if (onPartial && ++sincePartial >= PARTIAL_EVERY && speechFrames >= minSpeech) {
      sincePartial = 0;
      const snapshot = chunks.slice();
      onPartial(() => concat(snapshot), segStart, segId);
    }
  };

  const energy = (f) => {
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    return Math.sqrt(sum / f.length);
  };
  // Respaldo por volumen: el fondo se adapta rápido sin voz y despacio con ella,
  // así una música constante acaba contando como fondo
  const energyP = (rms) => {
    const voice = rms > Math.max(0.012, noise * 3);
    noise = voice ? noise * 0.998 + rms * 0.002 : noise * 0.95 + rms * 0.05;
    return voice ? 1 : 0;
  };

  // Frames a la espera de su probabilidad (el worker responde en orden)
  const waiting = [];
  const sid = ++nextSid;
  const v = getVad();
  let useVad = !v.failed;
  vadListeners.set(sid, {
    onP: (p) => {
      const w = waiting.shift();
      if (w) step(w.f, p, w.index);
    },
    onFail: () => {
      useVad = false;
      while (waiting.length) {
        const w = waiting.shift();
        step(w.f, energyP(w.rms), w.index);
      }
    },
  });

  const onFrame = (f) => {
    const index = framesIn++;
    const rms = energy(f);
    const now = performance.now();
    if (onLevel && now - lastLevel > 80) {
      lastLevel = now;
      onLevel(Math.min(1, rms * 12));
    }
    if (useVad && vad?.worker) {
      waiting.push({ f, rms, index });
      vad.worker.postMessage({ type: "frame", sid, audio: f.buffer.slice(0) });
    } else step(f, energyP(rms), index);
  };

  node.port.onmessage = ({ data }) => {
    if (ratio === 1) {
      // Ya llega a 16 kHz: solo agrupar en bloques de 512
      let i = 0;
      while (i < data.length) {
        const n = Math.min(FRAME - fill, data.length - i);
        frame.set(data.subarray(i, i + n), fill);
        fill += n;
        i += n;
        if (fill === FRAME) {
          onFrame(frame);
          frame = new Float32Array(FRAME);
          fill = 0;
        }
      }
      return;
    }
    // Remuestreo lineal a 16 kHz
    const input = carry.length ? Float32Array.from([...carry, ...data]) : data;
    let pos = resamplePos;
    while (pos + 1 < input.length) {
      const i = Math.floor(pos);
      const t = pos - i;
      frame[fill++] = input[i] * (1 - t) + input[i + 1] * t;
      if (fill === FRAME) {
        onFrame(frame);
        frame = new Float32Array(FRAME);
        fill = 0;
      }
      pos += ratio;
    }
    const keep = Math.floor(pos);
    carry = input.slice(keep);
    resamplePos = pos - keep;
  };

  return {
    stop: async () => {
      node.port.onmessage = null;
      try {
        source.disconnect();
        node.disconnect();
      } catch {}
      await ctx.close().catch(() => {});
      // Lo que quede por analizar se decide por volumen para no esperar
      vadListeners.delete(sid);
      vad?.worker?.postMessage({ type: "reset", sid });
      while (waiting.length) {
        const w = waiting.shift();
        step(w.f, w.rms > Math.max(0.012, noise * 3) ? 0.4 : 0, w.index);
      }
      if (speaking) flush();
      releaseVad();
    },
  };
}

// Frases que Whisper inventa cuando solo hay silencio o ruido
const HALLUCINATIONS = [
  /amara\.org/i,
  /^¡?gracias por ver(lo| el v[ií]deo)?!?\.?$/i,
  /^subt[ií]tulos/i,
  /^suscr[ií]bete/i,
  /^(thank you|thanks for watching)[.!]?$/i,
  /^[.…\s]*$/,
  // Palabras sueltas que salen de golpes de música o ruidos
  /^[¿¡]?(y|e|o|a|eh|ah|oh|mm+|hmm+|uh|um|you)[.,!?…]*$/i,
  /^[♪♫\s.…]*$/,
];
export function cleanText(text) {
  const t = text
    .replace(/\[(m[uú]sica|music|risas|aplausos|silencio|blank_audio)[^\]]*\]/gi, "")
    .replace(/\((m[uú]sica|music)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const bare = t.replace(/^[¡¿"«\s]+/, "");
  return HALLUCINATIONS.some((re) => re.test(t) || re.test(bare)) ? "" : t;
}

export const fmtClock = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return `${h ? `${pad(h)}:` : ""}${pad(m)}:${pad(s % 60)}`;
};
