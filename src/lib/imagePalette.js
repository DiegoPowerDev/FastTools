// Colores dominantes de una imagen o de un fotograma de video, en el navegador.
// Lo usan el extractor de paletas (Colores) y «Tema desde el fondo».

export const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const rgbHex = ([r, g, b]) => [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

// k-means++ sobre una muestra de píxeles; devuelve [{ rgb, share }] de mayor a menor
export function kmeans(pixels, k) {
  if (!pixels.length) return [];
  const centers = [pixels[Math.floor(Math.random() * pixels.length)]];
  while (centers.length < k) {
    const d = pixels.map((p) => Math.min(...centers.map((c) => dist2(p, c))));
    const total = d.reduce((s, v) => s + v, 0);
    if (!total) break;
    let r = Math.random() * total;
    let idx = 0;
    while ((r -= d[idx]) > 0 && idx < d.length - 1) idx++;
    centers.push(pixels[idx]);
  }
  const assign = new Array(pixels.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    let moved = false;
    for (let i = 0; i < pixels.length; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const dd = dist2(pixels[i], centers[c]);
        if (dd < bestD) {
          bestD = dd;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        moved = true;
      }
    }
    const sums = centers.map(() => [0, 0, 0, 0]);
    pixels.forEach((p, i) => {
      const s = sums[assign[i]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sums.forEach((s, c) => s[3] && (centers[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]));
    if (!moved) break;
  }
  const counts = centers.map(() => 0);
  assign.forEach((c) => counts[c]++);
  return centers
    .map((rgb, c) => ({ rgb, share: counts[c] / pixels.length }))
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share);
}

// Píxeles de algo dibujable (imagen o video), reducido a ~140 px de lado
function pixelsOf(source, width, height) {
  const scale = Math.min(1, 140 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data; // falla si la imagen no admite CORS
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // transparente
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  return pixels;
}

export async function samplePixels(src) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error("No se pudo leer la imagen"));
    img.src = src;
  });
  return pixelsOf(img, img.naturalWidth, img.naturalHeight);
}

// Un fotograma del video (en el segundo indicado). Solo descarga lo necesario.
export async function sampleVideoFrame(src, time = 1) {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    await new Promise((resolve, reject) => {
      const fail = () => reject(new Error("No se pudo leer el video de fondo"));
      const timer = setTimeout(fail, 15000);
      video.onerror = () => (clearTimeout(timer), fail());
      video.onloadedmetadata = () => {
        video.currentTime = Math.min(Math.max(0, time), Math.max(0, (video.duration || 1) - 0.1));
      };
      video.onseeked = () => (clearTimeout(timer), resolve());
      video.src = src;
    });
    return pixelsOf(video, video.videoWidth, video.videoHeight);
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

// Fondo que se ve ahora mismo (lo marcan los componentes de fondo con data-ft-bg)
export async function sampleCurrentBackground() {
  const el = [...document.querySelectorAll("[data-ft-bg]")].find((e) => e.getClientRects().length && (e.currentSrc || e.src));
  if (!el) throw new Error("No hay fondo de pantalla que leer");
  const src = el.currentSrc || el.src;
  if (el.tagName === "VIDEO") return sampleVideoFrame(src, el.currentTime || 1);
  try {
    return await samplePixels(src);
  } catch {
    // Sin CORS: se descarga por el servidor (solo imágenes; un video pesa demasiado)
    const res = await fetch("/api/download-resource", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: new URL(src, location.href).href }),
    });
    if (!res.ok) throw new Error("No se pudo leer el fondo");
    const url = URL.createObjectURL(await res.blob());
    try {
      return await samplePixels(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
