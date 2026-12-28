"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import ReactCrop, { centerCrop, makeAspectCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { BrushCleaningIcon, Crop, ImageUpscale } from "lucide-react";
import EmptyState from "@/components/ui/emptyState";
import {
  IconDeviceFloppy,
  IconRotateClockwise2,
  IconFlipVertical,
  IconCopy,
  IconCode,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import { IconArrowsMaximize, IconArrowsMinimize, IconPhoto, IconStack2 } from "@tabler/icons-react";
import { useIsMobile } from "@/hooks/useIsMobile";
import ImageBatch, { baseName, canvasToBlob, loadBitmap } from "@/components/images/ImageBatch";

const RATIOS = [
  { label: "Libre", value: null },
  { label: "1:1", value: 1 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:2", value: 3 / 2 },
];
const FORMATS = ["png", "jpeg", "webp"];
const DEFAULT_CROP = { unit: "%", x: 10, y: 10, width: 80, height: 80 };

// Formato que el canvas sabe exportar (SVG, GIF, BMP… se guardan como PNG)
const exportable = (type) => {
  const f = (type || "").split("/")[1]?.toLowerCase();
  return FORMATS.includes(f) ? f : f === "jpg" ? "jpeg" : "png";
};

const WIDTHS = [
  [0, "Original"],
  [2048, "2048"],
  [1080, "1080"],
  [512, "512"],
];

// Lote: recorte centrado a una proporción fija, mismo ancho y formato
function BatchOptions({ value, onChange, theme, textTheme }) {
  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  return (
    <div className="flex flex-col gap-2 font-mono text-[11px]">
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-16 opacity-60">Proporción</span>
        {RATIOS.filter((r) => r.value).map((r) => (
          <button key={r.label} type="button" onClick={() => onChange({ ...value, ratio: r.label })} style={chip(value.ratio === r.label)} className="rounded-[3px] px-2 py-0.5 font-bold">
            {r.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-16 opacity-60">Ancho</span>
        {WIDTHS.map(([v, l]) => (
          <button key={v} type="button" onClick={() => onChange({ ...value, width: v })} style={chip(value.width === v)} className="rounded-[3px] px-2 py-0.5">
            {l}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="w-16 opacity-60">Formato</span>
        {["original", ...FORMATS].map((f) => (
          <button key={f} type="button" onClick={() => onChange({ ...value, format: f })} style={chip(value.format === f)} className="rounded-[3px] px-2 py-0.5 font-bold uppercase">
            {f === "original" ? "Igual" : f}
          </button>
        ))}
      </div>
      <span className="opacity-50">Se recorta desde el centro de cada imagen.</span>
    </div>
  );
}

export default function ImageCropper({ theme, textTheme, expanded: expandedProp = false, onToggleExpand }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [batch, setBatch] = useState(false);
  const [batchOpts, setBatchOpts] = useState({ ratio: "1:1", width: 0, format: "original" });
  const processBatch = async (file) => {
    const bmp = await loadBitmap(file);
    const ratio = RATIOS.find((r) => r.label === batchOpts.ratio)?.value || 1;
    let cw = bmp.width;
    let ch = Math.round(cw / ratio);
    if (ch > bmp.height) {
      ch = bmp.height;
      cw = Math.round(ch * ratio);
    }
    const sx = Math.round((bmp.width - cw) / 2);
    const sy = Math.round((bmp.height - ch) / 2);
    const k = batchOpts.width ? Math.min(1, batchOpts.width / cw) : 1;
    const ow = Math.max(1, Math.round(cw * k));
    const oh = Math.max(1, Math.round(ch * k));
    const canvas = document.createElement("canvas");
    canvas.width = ow;
    canvas.height = oh;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    const fmt = batchOpts.format === "original" ? exportable(file.type) : batchOpts.format;
    if (fmt === "jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, ow, oh);
    }
    ctx.drawImage(bmp, sx, sy, cw, ch, 0, 0, ow, oh);
    bmp.close();
    const blob = await canvasToBlob(canvas, `image/${fmt}`, fmt === "png" ? undefined : 0.92);
    if (!blob) throw new Error("No se pudo codificar");
    return { blob, name: `${baseName(file.name)}_${batchOpts.ratio.replace(":", "x")}.${blob.type.split("/")[1].replace("jpeg", "jpg")}` };
  };
  const [imageUrl, setImageUrl] = useState(null);
  const [imageName, setImageName] = useState("image");
  const [format, setFormat] = useState("png");
  const [imageReady, setImageReady] = useState(false);
  const [aspect, setAspect] = useState(null);
  const [crop, setCrop] = useState(DEFAULT_CROP);
  const [natural, setNatural] = useState({ w: 0, h: 0 });

  const imgRef = useRef(null);
  const urlRef = useRef(null);

  const setSource = (url) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = url;
    setImageReady(false);
    setImageUrl(url);
  };

  useEffect(() => () => urlRef.current && URL.revokeObjectURL(urlRef.current), []);

  const onDrop = useCallback((acceptedFiles) => {
    const file = acceptedFiles?.[0];
    if (!file) return;
    setImageName(file.name.replace(/\.[^/.]+$/, "") || "image");
    setFormat(exportable(file.type));
    setSource(URL.createObjectURL(file));
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [] },
    maxFiles: 1,
  });

  const fitCrop = (ratio, w, h) =>
    ratio ? centerCrop(makeAspectCrop({ unit: "%", width: 80 }, ratio, w, h), w, h) : DEFAULT_CROP;

  const onImgLoad = (e) => {
    const img = e.currentTarget;
    imgRef.current = img;
    setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    setCrop(fitCrop(aspect, img.width, img.height));
    setImageReady(true);
  };

  const chooseRatio = (ratio) => {
    setAspect(ratio);
    const img = imgRef.current;
    if (img) setCrop(fitCrop(ratio, img.width, img.height));
  };

  // Recorte en píxeles reales de la imagen (react-image-crop trabaja en % o px mostrados)
  const getPixelCrop = (c, image) => {
    if (!image || !c?.width || !c?.height) return null;
    const nw = image.naturalWidth;
    const nh = image.naturalHeight;
    const sx = c.unit === "%" ? nw / 100 : nw / image.width;
    const sy = c.unit === "%" ? nh / 100 : nh / image.height;
    const x = Math.round(Math.max(0, Math.min(c.x * sx, nw)));
    const y = Math.round(Math.max(0, Math.min(c.y * sy, nh)));
    let width = Math.round(Math.max(1, Math.min(c.width * sx, nw - x)));
    let height = Math.round(Math.max(1, Math.min(c.height * sy, nh - y)));
    // Con proporción fija, la altura sale exacta del ancho (evita 1280×1279 en 1:1)
    if (aspect) {
      height = Math.round(width / aspect);
      if (y + height > nh) {
        height = nh - y;
        width = Math.round(height * aspect);
      }
    }
    return { x, y, width, height };
  };

  const pixel = imageReady ? getPixelCrop(crop, imgRef.current) : null;

  const renderCrop = () => {
    if (!pixel) return null;
    const canvas = document.createElement("canvas");
    canvas.width = pixel.width;
    canvas.height = pixel.height;
    const ctx = canvas.getContext("2d");
    if (format === "jpeg") {
      ctx.fillStyle = "#fff"; // JPEG no tiene transparencia
      ctx.fillRect(0, 0, pixel.width, pixel.height);
    }
    ctx.drawImage(imgRef.current, pixel.x, pixel.y, pixel.width, pixel.height, 0, 0, pixel.width, pixel.height);
    return canvas;
  };

  const toBlob = (canvas, mime) => new Promise((r) => canvas.toBlob(r, mime, 0.95));

  const download = async () => {
    const canvas = renderCrop();
    if (!canvas) return;
    const blob = await toBlob(canvas, `image/${format}`);
    const ext = (blob?.type.split("/")[1] || "png").replace("jpeg", "jpg");
    const link = document.createElement("a");
    link.download = `${imageName}-${pixel.width}x${pixel.height}.${ext}`;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const copyImage = async () => {
    const canvas = renderCrop();
    if (!canvas) return;
    try {
      // El portapapeles solo acepta PNG
      const blob = await toBlob(canvas, "image/png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast.success("Imagen recortada copiada");
    } catch {
      toast.error("Tu navegador no puede copiar imágenes");
    }
  };

  const copyBase64 = async () => {
    const canvas = renderCrop();
    if (!canvas) return;
    try {
      await navigator.clipboard.writeText(canvas.toDataURL(`image/${format}`, 0.95));
      toast.success("Base64 copiado");
    } catch {
      toast.error("No se pudo copiar al portapapeles");
    }
  };

  // Rota 90° o voltea creando una nueva imagen de origen
  const transform = (kind) => {
    const img = imgRef.current;
    if (!img) return;
    const canvas = document.createElement("canvas");
    const rotate = kind === "rotate";
    canvas.width = rotate ? img.naturalHeight : img.naturalWidth;
    canvas.height = rotate ? img.naturalWidth : img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (rotate) {
      ctx.translate(canvas.width, 0);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, 0, 0);
    canvas.toBlob((blob) => blob && setSource(URL.createObjectURL(blob)), "image/png");
  };

  const reset = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setImageUrl(null);
    setImageName("image");
    setImageReady(false);
    setAspect(null);
    setCrop(DEFAULT_CROP);
    imgRef.current = null;
  };

  const chip = (active) =>
    active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };
  const iconBtn = "rounded-[3px] p-1.5 hover:bg-white/10 disabled:opacity-30";

  return (
    <div style={{ border: `2px solid ${theme}` }} className="flex flex-col h-full rounded-xl overflow-hidden">
      <div style={{ backgroundColor: theme }} className="relative h-14 shrink-0 items-center justify-center flex px-2 w-full">
        <button
          type="button"
          onClick={() => setBatch((b) => !b)}
          aria-pressed={batch}
          aria-label={batch ? "Volver a una imagen" : "Recortar varias imágenes (lote)"}
          title={batch ? "Una imagen" : "Lote: misma proporción para varias imágenes, descarga en ZIP"}
          style={{ color: textTheme }}
          className="flex w-12 shrink-0 items-center justify-center rounded p-2 hover:opacity-80 active:scale-110"
        >
          {batch ? <IconPhoto size={24} /> : <IconStack2 size={24} />}
        </button>
        <div className="ft-title text-xl w-full font-bold uppercase flex justify-center items-center">{batch ? "RECORTAR EN LOTE" : "RECORTAR IMAGEN"}</div>
        {!batch && (
          <button
            aria-label="Limpiar"
            onClick={reset}
            className="active:scale-110 duration-200 flex justify-center items-center p-2 rounded hover:opacity-80"
          >
            <BrushCleaningIcon color={textTheme} size={30} />
          </button>
        )}
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar"}
            style={{ color: textTheme }}
            className="hidden shrink-0 rounded p-2 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>
      <input {...getInputProps()} id="ImageToCrop" className="hidden" />
      {batch ? (
        <div style={{ backgroundColor: `${theme}90` }} className="flex min-h-0 flex-1 flex-col">
          <ImageBatch
            theme={theme}
            textTheme={textTheme}
            expanded={expanded}
            process={processBatch}
            zipName="imagenes_recortadas"
            settingsKey={JSON.stringify(batchOpts)}
            hint="Misma proporción para todas, desde el centro · se procesa en tu equipo"
            options={<BatchOptions value={batchOpts} onChange={setBatchOpts} theme={theme} textTheme={textTheme} />}
          />
        </div>
      ) : !imageUrl ? (
        <div
          style={{ backgroundColor: `${theme}90` }}
          {...getRootProps()}
          className="flex-1 cursor-pointer w-full flex items-center justify-center p-4"
        >
          <EmptyState
            icon={isDragActive ? ImageUpscale : Crop}
            active={isDragActive}
            title={isDragActive ? "¡Suéltala!" : "Suelta una imagen o haz clic para buscar"}
            hint="Proporción libre o fija · rotar · voltear · exporta PNG, JPEG, WEBP"
          />
        </div>
      ) : (
        <div
          style={{ backgroundColor: `${theme}90` }}
          className="flex-1 min-h-0 grid md:grid-cols-[minmax(0,1fr)_minmax(200px,34%)] grid-cols-1 gap-3 p-3 max-md:overflow-y-auto"
        >
          <div className="flex flex-col gap-2 min-h-0 items-center justify-center">
            {/* La imagen ocupa todo el espacio libre (unidades del contenedor) */}
            <div className="flex h-72 w-full shrink-0 items-center justify-center md:h-auto md:min-h-0 md:flex-1 md:shrink" style={{ containerType: "size" }}>
            <ReactCrop
              crop={crop}
              aspect={aspect ?? undefined}
              onChange={(_, percent) => setCrop(percent)}
              keepSelection
              ruleOfThirds
              style={{ maxWidth: "100cqw", maxHeight: "100cqh" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="imagen a recortar" onLoad={onImgLoad} className="block w-auto" style={{ maxWidth: "100cqw", maxHeight: "100cqh" }} />
            </ReactCrop>
            </div>
            <div className="font-mono text-[11px] text-ft-ink/60">
              {pixel ? `${pixel.width} × ${pixel.height} px` : "—"}
              <span className="opacity-60"> de {natural.w} × {natural.h}</span>
            </div>
          </div>

          <div style={{ color: textTheme }} className="flex flex-col gap-3 min-h-0 overflow-y-auto">
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-widest opacity-60">Proporción</div>
              <div className="grid grid-cols-3 gap-1">
                {RATIOS.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => chooseRatio(r.value)}
                    aria-pressed={aspect === r.value}
                    style={chip(aspect === r.value)}
                    className="rounded-[3px] py-1 font-mono text-[11px] font-bold"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1">
              <div className="flex gap-1">
                <button type="button" title="Rotar 90°" aria-label="Rotar 90°" onClick={() => transform("rotate")} disabled={!imageReady} className={iconBtn}>
                  <IconRotateClockwise2 size={20} />
                </button>
                <button type="button" title="Voltear horizontalmente" aria-label="Voltear horizontalmente" onClick={() => transform("flip")} disabled={!imageReady} className={iconBtn}>
                  <IconFlipVertical size={20} />
                </button>
              </div>
              <div className="flex gap-1">
                {FORMATS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(f)}
                    aria-pressed={format === f}
                    style={chip(format === f)}
                    className="rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                  >
                    {f === "jpeg" ? "jpg" : f}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto flex flex-col gap-2">
              <div className="flex flex-col gap-2">
                <Button
                  disabled={!imageReady}
                  onClick={copyImage}
                  style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
                  className="h-11 w-full justify-start gap-2 px-4 hover:opacity-80 font-bold text-sm"
                  title="Copiar la imagen recortada al portapapeles"
                >
                  <IconCopy size={20} /> COPIAR IMAGEN
                </Button>
                <Button
                  disabled={!imageReady}
                  onClick={copyBase64}
                  style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
                  className="h-11 w-full justify-start gap-2 px-4 hover:opacity-80 font-bold text-sm"
                  title="Copiar la imagen recortada como Base64 (data URL)"
                >
                  <IconCode size={20} /> COPIAR BASE64
                </Button>
              </div>
              <Button
                disabled={!imageReady}
                onClick={download}
                style={{ color: theme, backgroundColor: textTheme }}
                className="ft-grad h-11 hover:opacity-80 w-full font-bold"
              >
                DESCARGAR <IconDeviceFloppy size={18} />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
