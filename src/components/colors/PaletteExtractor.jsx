"use client";
// Extrae la paleta dominante de una imagen (archivo, pegar o URL) con k-means
// en el navegador. Nada se sube a ningún servidor salvo la descarga por URL.
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, ImageUp, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "../ui/button";

const toHex = ([r, g, b]) =>
  [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// k-means++ sobre una muestra de píxeles; devuelve [{ rgb, share }]
function kmeans(pixels, k) {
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

async function samplePixels(src) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error("No se pudo leer la imagen"));
    img.src = src;
  });
  const scale = Math.min(1, 140 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // transparente
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  return pixels;
}

export default function PaletteExtractor({ open, onOpenChange, colors, setColors, theme, textTheme }) {
  const [src, setSrc] = useState(null);
  const [url, setUrl] = useState("");
  const [count, setCount] = useState(6);
  const [palette, setPalette] = useState([]);
  const [picked, setPicked] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const pixelsRef = useRef(null);
  const fileRef = useRef(null);
  const objectUrl = useRef(null);

  const freeSlots = colors.filter((c) => !c?.color).length;

  const compute = useCallback((k) => {
    const pixels = pixelsRef.current;
    if (!pixels) return;
    // Merge de tonos casi idénticos
    const raw = kmeans(pixels, k + 2);
    const out = [];
    for (const c of raw) {
      if (out.every((o) => dist2(o.rgb, c.rgb) > 600)) out.push(c);
      if (out.length === k) break;
    }
    setPalette(out);
    setPicked(new Set(out.map((_, i) => i)));
  }, []);

  const loadSrc = async (nextSrc) => {
    setBusy(true);
    try {
      pixelsRef.current = await samplePixels(nextSrc);
      if (!pixelsRef.current.length) throw new Error("La imagen está vacía o es transparente");
      setSrc(nextSrc);
      compute(count);
    } catch (err) {
      toast.error(err.message || "No se pudo leer la imagen");
    } finally {
      setBusy(false);
    }
  };

  const loadFile = (file) => {
    if (!file?.type?.startsWith("image/")) return toast.error("Elige un archivo de imagen");
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    loadSrc(objectUrl.current);
  };

  const loadUrl = async () => {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) return toast.error("Escribe una URL que empiece por http(s)://");
    setBusy(true);
    try {
      // Por el servidor, para evitar bloqueos CORS
      const res = await fetch("/api/download-resource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: u }),
      });
      if (!res.ok) throw new Error("No se pudo descargar la imagen");
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) throw new Error("Esa URL no es una imagen");
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(blob);
      await loadSrc(objectUrl.current);
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  // Pegar una imagen con Ctrl/⌘ + V mientras el diálogo está abierto
  useEffect(() => {
    if (!open) return;
    const onPaste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        loadFile(item.getAsFile());
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => objectUrl.current && URL.revokeObjectURL(objectUrl.current), []);

  const chosen = palette.filter((_, i) => picked.has(i));

  const save = () => {
    if (!chosen.length) return toast.error("Elige al menos un color");
    const free = colors.map((c, i) => (!c?.color ? i : -1)).filter((i) => i !== -1);
    if (!free.length) return toast.error("No quedan espacios libres en Colores");
    const toSave = chosen.slice(0, free.length);
    toSave.forEach((c, j) => {
      const hex = toHex(c.rgb);
      setColors(free[j], `#${hex.toUpperCase()}`, hex);
    });
    if (toSave.length < chosen.length) {
      toast(`Solo había ${free.length} espacios libres: se guardaron ${toSave.length} colores`);
    } else toast.success(`${toSave.length} colores guardados`);
    onOpenChange(false);
  };

  const copyCss = async () => {
    const css = `:root {\n${chosen.map((c, i) => `  --paleta-${i + 1}: #${toHex(c.rgb)};`).join("\n")}\n}`;
    try {
      await navigator.clipboard.writeText(css);
      toast.success("Variables CSS copiadas");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const chip = (active) =>
    active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
        className="w-[95vw] max-w-lg max-h-[90dvh] overflow-y-auto gap-3"
      >
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          Extraer paleta
        </DialogTitle>
        <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
          Sube, arrastra o pega (Ctrl/⌘ + V) una imagen
        </DialogDescription>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            loadFile(e.dataTransfer.files?.[0]);
          }}
          style={{ borderColor: drag ? textTheme : `${textTheme}50` }}
          className="ft-drop relative flex h-40 items-center justify-center overflow-hidden rounded-[4px] border-2 border-dashed bg-black/40"
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="Imagen de origen" className="h-full w-full object-contain" />
          ) : (
            <span className="flex flex-col items-center gap-1 text-sm font-semibold opacity-80">
              <ImageUp className="h-6 w-6" />
              Elegir imagen
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50">
              <Loader2 className="h-6 w-6 animate-spin" />
            </span>
          )}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files?.[0])} />

        <div className="flex gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadUrl()}
            placeholder="…o pega la URL de una imagen"
            aria-label="URL de la imagen"
            style={{ color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme }}
            className="h-9 flex-1 rounded px-2 font-mono text-xs placeholder:opacity-40"
          />
          <Button onClick={loadUrl} disabled={busy || !url.trim()} style={{ color: theme, backgroundColor: textTheme }} className="h-9 font-bold">
            Cargar
          </Button>
        </div>

        {palette.length > 0 && (
          <>
            <div className="flex items-center gap-1 font-mono text-[11px]">
              <span className="mr-1 uppercase tracking-widest opacity-60">Colores</span>
              {[3, 4, 5, 6, 8, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setCount(n);
                    compute(n);
                  }}
                  style={chip(count === n)}
                  className="h-6 w-7 rounded-[3px] font-bold"
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex h-10 overflow-hidden rounded-[6px]">
              {palette.map((c, i) => (
                <span
                  key={i}
                  style={{ backgroundColor: `#${toHex(c.rgb)}`, flexGrow: Math.max(c.share, 0.04), opacity: picked.has(i) ? 1 : 0.25 }}
                  title={`${Math.round(c.share * 100)}%`}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
              {palette.map((c, i) => {
                const hex = `#${toHex(c.rgb).toUpperCase()}`;
                const on = picked.has(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setPicked((s) => {
                        const n = new Set(s);
                        n.has(i) ? n.delete(i) : n.add(i);
                        return n;
                      })
                    }
                    style={{ outline: `1px solid ${textTheme}${on ? "90" : "25"}` }}
                    className="flex items-center gap-2 rounded-[4px] bg-black/40 p-1.5 text-left font-mono text-xs"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px]" style={{ backgroundColor: hex }}>
                      {on && <Check className="h-4 w-4 mix-blend-difference text-white" strokeWidth={3} />}
                    </span>
                    <span className="flex-1">{hex}</span>
                    <span className="opacity-50">{Math.round(c.share * 100)}%</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1 font-mono text-[11px] opacity-60">{freeSlots} espacios libres</span>
              <Button variant="ghost" onClick={copyCss} disabled={!chosen.length} className="h-9 font-bold" style={{ color: textTheme }}>
                <Copy className="h-4 w-4" /> CSS
              </Button>
              <Button onClick={save} disabled={!chosen.length || !freeSlots} style={{ color: theme, backgroundColor: textTheme }} className="h-9 font-bold">
                Guardar {chosen.length} en Colores
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
