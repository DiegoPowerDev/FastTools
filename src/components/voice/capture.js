// Captura de audio para Whisper: pasa un MediaStream a mono 16 kHz y lo corta
// en frases usando las pausas (detector de voz por energía con umbral adaptable).
const TARGET = 16000;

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

/**
 * @param {MediaStream} stream
 * @param {(audio: Float32Array, startSec: number) => void} onSegment
 * @param {{ onLevel?: (v:number)=>void, silenceMs?: number, maxSec?: number, t0?: number }} opts
 */
export async function startCapture(stream, onSegment, { onLevel, silenceMs = 650, maxSec = 20, t0 = performance.now() } = {}) {
  const ctx = new AudioContext();
  // Puede nacer suspendido (política de reproducción automática)
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
  workletUrl ||= URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
  await ctx.audioWorklet.addModule(workletUrl);
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "ft-tap");
  // Salida en silencio: el nodo tiene que estar conectado para procesar
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(node).connect(mute).connect(ctx.destination);

  const ratio = ctx.sampleRate / TARGET;
  const FRAME = 480; // 30 ms a 16 kHz
  let carry = new Float32Array(0);
  let resamplePos = 0;
  let frame = new Float32Array(FRAME);
  let fill = 0;

  let noise = 0.004; // nivel de fondo estimado
  let speaking = false;
  let silentFrames = 0;
  let speechFrames = 0;
  let chunks = [];
  let segStart = 0;
  const preroll = [];
  const PREROLL = 10; // 300 ms antes de la voz
  const silenceFrames = Math.round(silenceMs / 30);
  const maxFrames = Math.round((maxSec * 1000) / 30);
  let lastLevel = 0;

  const flush = () => {
    if (speechFrames >= 8) {
      const total = chunks.reduce((a, c) => a + c.length, 0);
      const out = new Float32Array(total);
      let o = 0;
      for (const c of chunks) {
        out.set(c, o);
        o += c.length;
      }
      onSegment(out, segStart);
    }
    chunks = [];
    speaking = false;
    silentFrames = 0;
    speechFrames = 0;
  };

  const onFrame = (f) => {
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    const rms = Math.sqrt(sum / f.length);
    const voice = rms > Math.max(0.012, noise * 3.2);
    // El fondo se adapta despacio, y solo cuando no hay voz
    if (!voice) noise = noise * 0.97 + rms * 0.03;
    const now = performance.now();
    if (onLevel && now - lastLevel > 80) {
      lastLevel = now;
      onLevel(Math.min(1, rms * 12));
    }
    if (!speaking) {
      preroll.push(f);
      if (preroll.length > PREROLL) preroll.shift();
      if (voice) {
        speaking = true;
        segStart = (now - t0) / 1000 - preroll.length * 0.03;
        chunks = [...preroll];
        preroll.length = 0;
        speechFrames = 1;
      }
      return;
    }
    chunks.push(f);
    if (voice) {
      speechFrames++;
      silentFrames = 0;
    } else silentFrames++;
    if (silentFrames >= silenceFrames || chunks.length >= maxFrames) flush();
  };

  node.port.onmessage = ({ data }) => {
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
      if (speaking) flush();
      try {
        source.disconnect();
        node.disconnect();
      } catch {}
      await ctx.close().catch(() => {});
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
];
export function cleanText(text) {
  const t = text
    .replace(/\[(m[uú]sica|music|risas|aplausos|silencio|blank_audio)[^\]]*\]/gi, "")
    .replace(/\((m[uú]sica|music)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return HALLUCINATIONS.some((re) => re.test(t)) ? "" : t;
}

export const fmtClock = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return `${h ? `${pad(h)}:` : ""}${pad(m)}:${pad(s % 60)}`;
};
