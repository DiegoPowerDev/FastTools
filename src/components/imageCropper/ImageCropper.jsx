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

export default function ImageCropper({ theme, textTheme }) {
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
        <div className="w-12 p-2"></div>
        <div className="ft-title text-xl w-full font-bold uppercase flex justify-center items-center">RECORTAR IMAGEN</div>
        <button
          aria-label="limpiar"
          onClick={reset}
          className="active:scale-110 duration-200 flex justify-center items-center p-2 rounded hover:opacity-80"
        >
          <BrushCleaningIcon color={textTheme} size={30} />
        </button>
      </div>
      <input {...getInputProps()} id="ImageToCrop" className="hidden" />
      {!imageUrl ? (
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
            <div className="font-mono text-[11px] text-white/60">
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
                className="h-11 hover:opacity-80 w-full font-bold"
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
