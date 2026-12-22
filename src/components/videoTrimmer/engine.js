// Motor del recortador: todo ocurre en el navegador con WebCodecs (Mediabunny).
// El video nunca sale del equipo del usuario.
import {
  Input,
  Output,
  Conversion,
  BlobSource,
  BufferTarget,
  ALL_FORMATS,
  Mp4OutputFormat,
  WebMOutputFormat,
  Quality,
  CanvasSink,
  canEncodeVideo,
  canEncodeAudio,
  ConversionCanceledError,
} from "mediabunny";
import { GIFEncoder, quantize, applyPalette } from "gifenc";

export { ConversionCanceledError };

export const canExport = () =>
  typeof window !== "undefined" && "VideoEncoder" in window && "VideoDecoder" in window;

export const FRAMES = [
  { id: "original", label: "Original" },
  { id: "9:16", label: "Vertical 9:16", ratio: 9 / 16 },
  { id: "1:1", label: "Cuadrado 1:1", ratio: 1 },
  { id: "4:5", label: "Retrato 4:5", ratio: 4 / 5 },
  { id: "16:9", label: "Horizontal 16:9", ratio: 16 / 9 },
];
// Mbps a 1080p 30 fps; se escala por píxeles y fps de salida
export const QUALITIES = [
  { id: "original", label: "Original", hint: "sin recomprimir si se puede" },
  { id: "high", label: "Alta", mbps: 8 },
  { id: "medium", label: "Media", mbps: 4 },
  { id: "low", label: "Ligera", mbps: 2 },
];
export const RESOLUTIONS = [0, 1080, 720, 480];
export const FPS = [0, 60, 30, 24];
const AUDIO_BPS = 128_000;
const GIF_MAX = 480;
const GIF_FPS = 12;

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

/** Lee lo necesario del archivo: tamaño, códecs, fps, audio */
export async function probe(blob) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("El archivo no tiene pista de video");
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    let fps = 0;
    try {
      fps = (await video.computePacketStats(120)).averagePacketRate || 0;
    } catch {}
    return {
      width: video.displayWidth,
      height: video.displayHeight,
      codec: video.codec,
      canDecode: await video.canDecode(),
      hasAudio: !!audio,
      audioCodec: audio?.codec ?? null,
      duration,
      fps,
      bitrate: duration ? (blob.size * 8) / duration : 0,
      size: blob.size,
    };
  } finally {
    input.dispose();
  }
}

/** Recorte del encuadre (en píxeles de la imagen original) o null */
export function cropFor(meta, frame, pos = 0.5) {
  const f = FRAMES.find((x) => x.id === frame);
  if (!f?.ratio || !meta?.width) return null;
  const { width: W, height: H } = meta;
  if (Math.abs(W / H - f.ratio) < 0.01) return null;
  if (W / H > f.ratio) {
    const w = even(H * f.ratio);
    return { left: even((W - w) * pos), top: 0, width: w, height: H };
  }
  const h = even(W / f.ratio);
  return { left: 0, top: even((H - h) * pos), width: W, height: h };
}

/** Tramos a exportar: los añadidos o, si no hay, la selección actual */
export const segmentsOf = (s) =>
  (s.segments?.length ? s.segments : [{ start: s.start, end: s.end }])
    .filter((x) => x.end - x.start > 0.05)
    .sort((a, b) => a.start - b.start);

// Varios tramos: se exporta de inicio a fin y se descartan los huecos,
// desplazando los tiempos para que queden seguidos. Devuelve una función
// tiempo relativo → tiempo de salida (o null si cae en un hueco).
function gapMapper(segs) {
  const base = segs[0].start;
  const rel = segs.map((x) => ({ a: x.start - base, b: x.end - base }));
  return (t) => {
    let removed = 0;
    for (let k = 0; k < rel.length; k++) {
      if (k > 0) removed += rel[k].a - rel[k - 1].b;
      if (t < rel[k].a - 1e-4) return null;
      if (t < rel[k].b - 1e-4) return t - removed;
    }
    return null;
  };
}

/** Calcula la salida (tamaño, fps, bitrate, si hay que recodificar) y estima el peso */
export function plan(meta, s) {
  const segs = segmentsOf(s);
  const multi = segs.length > 1;
  const clip = segs.reduce((n, x) => n + (x.end - x.start), 0);
  const crop = cropFor(meta, s.frame, s.pos);
  const cw = crop?.width ?? meta.width;
  const ch = crop?.height ?? meta.height;

  if (s.format === "gif") {
    const scale = Math.min(1, GIF_MAX / Math.max(cw, ch));
    const w = even(cw * scale);
    const h = even(ch * scale);
    const frames = Math.ceil(clip * GIF_FPS);
    return { crop, w, h, fps: GIF_FPS, frames, transcode: true, est: frames * w * h * 0.3, segs, multi, clip };
  }
  if (s.format === "audio") {
    return { crop: null, transcode: multi, est: (AUDIO_BPS * clip) / 8, segs, multi, clip };
  }

  // 1080p = lado corto (también en vertical: 1080×1920); nunca se amplía
  const short = Math.min(cw, ch);
  const scale = s.res && short > s.res ? s.res / short : 1;
  const w = even(cw * scale);
  const h = even(ch * scale);
  const scaled = w !== even(meta.width) || h !== even(meta.height);
  const fps = s.fps && (!meta.fps || s.fps < meta.fps - 1) ? s.fps : 0;
  const q = QUALITIES.find((x) => x.id === s.quality) ?? QUALITIES[0];
  const transcode = multi || !!crop || scaled || !!fps || !!q.mbps || !codecFits(s.format, meta.codec);
  const outFps = fps || meta.fps || 30;
  const pixels = (w * h) / (1920 * 1080);
  const fpsFactor = outFps > 40 ? 1.5 : 1;
  let bps = null;
  if (q.mbps) bps = Math.max(250_000, q.mbps * 1e6 * pixels * fpsFactor);
  else if (transcode) {
    // "Original" pero hay que recodificar: no superar la calidad de origen
    const ref = 8e6 * pixels * fpsFactor * 1.5;
    bps = Math.max(250_000, Math.min(meta.bitrate * Math.min(1, pixels / ((meta.width * meta.height) / 2073600)), ref));
  }
  const audio = meta.hasAudio && !s.mute;
  const est = transcode
    ? ((bps + (audio ? AUDIO_BPS : 0)) * clip) / 8
    : meta.duration
      ? (meta.size * clip) / meta.duration
      : 0;
  return { crop, w, h, fps, bps, transcode, est, audio, segs, multi, clip };
}

const codecFits = (format, codec) =>
  format === "webm" ? ["vp8", "vp9", "av1"].includes(codec) : codec === "avc";

async function pickVideoCodec(format, meta, w, h) {
  if (codecFits(format, meta.codec)) return meta.codec;
  const list = format === "webm" ? ["vp9", "vp8", "av1"] : ["avc"];
  for (const c of list) if (await canEncodeVideo(c, { width: w, height: h })) return c;
  throw new Error(
    format === "webm"
      ? "Este navegador no puede crear WEBM; prueba con MP4"
      : "Este navegador no puede crear MP4 (H.264); prueba con WEBM"
  );
}

async function pickAudioCodec(format, meta) {
  const prefer = format === "webm" ? ["opus", "vorbis"] : ["aac", "opus"];
  if (prefer.includes(meta.audioCodec)) return meta.audioCodec;
  for (const c of prefer) if (await canEncodeAudio(c)) return c;
  return null;
}

/**
 * Exporta el tramo con los ajustes elegidos.
 * @returns {Promise<{blob: Blob, ext: string}>}
 */
export async function exportClip(file, meta, s, { onProgress, signal } = {}) {
  if (s.format === "gif") return exportGif(file, meta, s, { onProgress, signal });

  const p = plan(meta, s);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    let format, ext, mime, video, audio;
    if (s.format === "audio") {
      if (!meta.hasAudio) throw new Error("Este video no tiene audio");
      const aac = meta.audioCodec === "aac" || (await canEncodeAudio("aac"));
      format = aac ? new Mp4OutputFormat() : new WebMOutputFormat();
      ext = aac ? "m4a" : "webm";
      mime = aac ? "audio/mp4" : "audio/webm";
      const codec = aac ? "aac" : "opus";
      video = { discard: true };
      audio = codec === meta.audioCodec ? {} : { codec, quality: new Quality({ bitrate: AUDIO_BPS }) };
    } else {
      const webm = s.format === "webm";
      format = webm ? new WebMOutputFormat() : new Mp4OutputFormat();
      ext = webm ? "webm" : "mp4";
      mime = webm ? "video/webm" : "video/mp4";
      video = {};
      if (p.transcode) {
        video.codec = await pickVideoCodec(s.format, meta, p.w, p.h);
        video.width = p.w;
        video.height = p.h;
        video.fit = "fill";
        if (p.crop) video.crop = p.crop;
        if (p.fps) video.frameRate = p.fps;
        video.quality = new Quality({ bitrate: Math.round(p.bps) });
      }
      if (!p.audio) audio = { discard: true };
      else {
        const codec = await pickAudioCodec(s.format, meta);
        if (!codec) audio = { discard: true };
        else audio = codec === meta.audioCodec ? {} : { codec, quality: new Quality({ bitrate: AUDIO_BPS }) };
      }
    }

    if (p.multi) {
      const map = gapMapper(p.segs);
      const shift = (sample) => {
        const t = map(sample.timestamp);
        if (t == null) return null;
        sample.setTimestamp(t);
        return sample;
      };
      if (!video.discard) video.process = shift;
      if (!audio?.discard) {
        // Recodificar el audio para poder cortarlo por tramos
        const codec = audio.codec ?? meta.audioCodec;
        audio = { ...audio, codec, quality: new Quality({ bitrate: AUDIO_BPS }), process: shift };
        if (!(await canEncodeAudio(codec))) {
          const alt = s.format === "webm" ? "opus" : "aac";
          audio.codec = (await canEncodeAudio(alt)) ? alt : "opus";
        }
      }
    }

    const output = new Output({ format, target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: p.segs[0].start, end: p.segs[p.segs.length - 1].end },
      video,
      audio,
      // Corte exacto: si el inicio no cae en un fotograma clave, recodifica
      copy: s.exact ? { boundaryTolerance: 0 } : {},
      showWarnings: false,
    });
    if (!conversion.isValid) {
      throw new Error("Este navegador no puede procesar este video con esos ajustes");
    }
    if (onProgress) conversion.onProgress = (v) => onProgress(v);
    const abort = () => conversion.cancel();
    signal?.addEventListener("abort", abort, { once: true });
    try {
      await conversion.execute();
    } finally {
      signal?.removeEventListener("abort", abort);
    }
    return { blob: new Blob([output.target.buffer], { type: mime }), ext };
  } finally {
    input.dispose();
  }
}

async function exportGif(file, meta, s, { onProgress, signal } = {}) {
  const p = plan(meta, s);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    const sink = new CanvasSink(track, { width: p.w, height: p.h, fit: "fill", crop: p.crop ?? undefined, poolSize: 2 });
    const times = p.segs.flatMap((x) => Array.from({ length: Math.ceil((x.end - x.start) * p.fps) }, (_, i) => x.start + i / p.fps).filter((t) => t < x.end));
    const gif = GIFEncoder();
    const delay = Math.round(1000 / p.fps);
    let i = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (signal?.aborted) throw new ConversionCanceledError();
      if (wrapped) {
        const ctx = wrapped.canvas.getContext("2d", { willReadFrequently: true });
        const { data } = ctx.getImageData(0, 0, p.w, p.h);
        const palette = quantize(data, 256);
        gif.writeFrame(applyPalette(data, palette), p.w, p.h, { palette, delay });
      }
      i++;
      onProgress?.(i / times.length);
      // Ceder el hilo para que la interfaz siga respondiendo
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    gif.finish();
    return { blob: new Blob([gif.bytes()], { type: "image/gif" }), ext: "gif" };
  } finally {
    input.dispose();
  }
}

/** Miniaturas repartidas por el video para la línea de tiempo (data URL JPEG) */
export async function thumbnails(file, meta, count = 16, height = 64, signal) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    const width = even((meta.width / meta.height) * height);
    const sink = new CanvasSink(track, { width, height, fit: "fill", poolSize: 1 });
    const step = meta.duration / count;
    const times = Array.from({ length: count }, (_, i) => Math.min(meta.duration - 0.05, (i + 0.5) * step));
    const out = [];
    const tmp = document.createElement("canvas");
    tmp.width = width;
    tmp.height = height;
    const ctx = tmp.getContext("2d");
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (signal?.aborted) break;
      if (!wrapped) {
        out.push(null);
        continue;
      }
      ctx.drawImage(wrapped.canvas, 0, 0);
      out.push(tmp.toDataURL("image/jpeg", 0.6));
    }
    return out;
  } finally {
    input.dispose();
  }
}
