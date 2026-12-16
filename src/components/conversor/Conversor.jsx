"use client";

import { useEffect, useRef, useState } from "react";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { BrushCleaningIcon, ImageUp } from "lucide-react";
import EmptyState from "@/components/ui/emptyState";
import toast from "react-hot-toast";
import { IconClipboard, IconDeviceFloppy, IconLink, IconUnlink } from "@tabler/icons-react";
import { Button } from "../ui/button";

const LOSSY = ["webp", "jpeg", "avif"];
const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const SCALES = [25, 50, 75, 100];

const formatBytes = (n) =>
  n == null ? "—" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;

const isEditable = (el) =>
  el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export default function Conversor({ theme, textTheme }) {
  const canvasRef = useRef();
  const dragCounterRef = useRef(0);
  const [preview, setPreview] = useState(null);
  const [filename, setFilename] = useState("");
  const [originalSize, setOriginalSize] = useState(null);
  const [format, setFormat] = useState("webp");
  const [quality, setQuality] = useState(85);
  const [height, setHeight] = useState("");
  const [width, setWidth] = useState("");
  const [lockRatio, setLockRatio] = useState(true);
  const [aspectRatio, setAspectRatio] = useState(null);
  const [originalImage, setOriginalImage] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [estimate, setEstimate] = useState(null); // { size, type }

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const reset = () => {
    setPreview(null);
    setFilename("");
    setOriginalSize(null);
    setFormat("webp");
    setHeight("");
    setWidth("");
    setAspectRatio(null);
    setOriginalImage(null);
    setEstimate(null);
  };

  const handleImage = (file) => {
    if (!file || !file.type.startsWith("image/")) {
      toast.error("Selecciona un archivo de imagen válido");
      return;
    }
    if (/\.ico$/i.test(file.name) || file.type === "image/x-icon") {
      toast.error("Los archivos ICO no se pueden usar como entrada");
      return;
    }

    setFilename(file.name ? file.name.replace(/\.[^/.]+$/, "") : "pasted-image");
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      setPreview(url);
      setOriginalImage(img);
      setOriginalSize(file.size);
      setAspectRatio(img.width / img.height);
      setWidth(String(img.width));
      setHeight(String(img.height));
    };
    img.onerror = () => {
      toast.error("Error al cargar la imagen");
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // Pegar una imagen con Ctrl/⌘ V (si no estás escribiendo en un campo)
  useEffect(() => {
    const onPaste = (e) => {
      if (isEditable(document.activeElement)) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (!item) return;
      // Si el Color Picker también está activo, ambos la reciben: es lo esperado
      handleImage(item.getAsFile());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const mimeType = format === "URL" ? "image/webp" : `image/${format}`;
  const q = LOSSY.includes(format) || format === "URL" ? quality / 100 : undefined;
  const w = parseInt(width);
  const h = parseInt(height);
  const validSize = w > 0 && h > 0 && w <= 16384 && h <= 16384;

  const draw = (canvas, cw, ch) => {
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, cw, ch);
    // JPEG no tiene transparencia: fondo blanco en vez de negro
    if (format === "jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cw, ch);
    }
    ctx.drawImage(originalImage, 0, 0, cw, ch);
  };

  const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, mimeType, q));

  // Estimación del peso final (con debounce) para ver el ahorro antes de descargar
  useEffect(() => {
    if (!originalImage || !validSize || format === "ico") {
      setEstimate(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      const canvas = document.createElement("canvas");
      draw(canvas, w, h);
      const blob = await toBlob(canvas);
      if (!cancelled && blob) setEstimate({ size: format === "URL" ? Math.ceil((blob.size * 4) / 3) : blob.size, type: blob.type });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalImage, w, h, format, quality]);

  // Safari, por ejemplo, no codifica AVIF/WEBP y devuelve PNG sin avisar
  const unsupported = estimate && format !== "URL" && estimate.type !== mimeType;

  const copyDataURL = async () => {
    if (!validSize) return toast.error("Escribe una resolución válida");
    const canvas = canvasRef.current;
    draw(canvas, w, h);
    try {
      await navigator.clipboard.writeText(canvas.toDataURL(mimeType, q));
      toast.success("Data URL copiada");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items?.length) setIsDragging(true);
  };
  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) setIsDragging(false);
  };
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;
    if (e.dataTransfer.files?.length) handleImage(e.dataTransfer.files[0]);
  };

  const generateICO = async () => {
    const images = [];
    for (const size of ICO_SIZES) {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      // Encaja la imagen en el cuadrado sin deformarla
      const scale = Math.min(size / originalImage.width, size / originalImage.height);
      const dw = originalImage.width * scale;
      const dh = originalImage.height * scale;
      ctx.drawImage(originalImage, (size - dw) / 2, (size - dh) / 2, dw, dh);
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      images.push({ size, data: new Uint8Array(await blob.arrayBuffer()) });
    }

    const header = new DataView(new ArrayBuffer(6));
    header.setUint16(2, 1, true);
    header.setUint16(4, images.length, true);

    let offset = 6 + images.length * 16;
    const entries = images.map((img) => {
      const entry = new DataView(new ArrayBuffer(16));
      entry.setUint8(0, img.size === 256 ? 0 : img.size);
      entry.setUint8(1, img.size === 256 ? 0 : img.size);
      entry.setUint16(4, 1, true);
      entry.setUint16(6, 32, true);
      entry.setUint32(8, img.data.length, true);
      entry.setUint32(12, offset, true);
      offset += img.data.length;
      return new Uint8Array(entry.buffer);
    });

    return new Blob([new Uint8Array(header.buffer), ...entries, ...images.map((i) => i.data)], {
      type: "image/x-icon",
    });
  };

  const save = (blob, ext) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${filename}.${ext}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const download = async () => {
    if (!originalImage) return;
    if (format === "ico") {
      try {
        save(await generateICO(), "ico");
        toast.success("ICO generado (16–256 px)");
      } catch (error) {
        toast.error("Error al generar el ICO: " + error.message);
      }
      return;
    }
    if (!validSize) return toast.error("Escribe una resolución válida");

    const canvas = canvasRef.current;
    draw(canvas, w, h);
    const blob = await toBlob(canvas);
    if (!blob) return toast.error(`Formato "${format}" no soportado`);
    const ext = blob.type.split("/")[1].replace("jpeg", "jpg");
    save(blob, ext);
    if (blob.type !== mimeType) toast(`Tu navegador no puede codificar ${format.toUpperCase()}; se guardó como ${ext.toUpperCase()}`);
    else toast.success("¡Imagen convertida!");
  };

  const setW = (val) => {
    setWidth(val);
    if (lockRatio && val && aspectRatio) setHeight(String(Math.round(parseInt(val) / aspectRatio)));
  };
  const setH = (val) => {
    setHeight(val);
    if (lockRatio && val && aspectRatio) setWidth(String(Math.round(parseInt(val) * aspectRatio)));
  };

  const savings = estimate && originalSize ? Math.round((1 - estimate.size / originalSize) * 100) : null;
  const fieldStyle = { color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` };

  return (
    <div
      style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90` }}
      className="flex flex-col h-full rounded-xl overflow-hidden"
    >
      <div style={{ backgroundColor: theme }} className="relative h-14 shrink-0 items-center justify-center flex px-2 w-full">
        <div className="w-12 p-2"></div>
        <div className="ft-title text-xl w-full font-bold uppercase flex justify-center items-center">CONVERTIR IMAGEN</div>
        <button
          aria-label="limpiar"
          onClick={reset}
          className="active:scale-110 duration-200 flex justify-center items-center p-2 rounded hover:opacity-80"
        >
          <BrushCleaningIcon color={textTheme} size={30} />
        </button>
      </div>

      <div
        className={`${
          preview ? "grid md:grid-cols-[3fr_2fr] grid-cols-1 md:items-stretch items-center" : "grid grid-cols-1 items-center"
        } flex-1 min-h-0`}
      >
        <div
          className="w-full h-full min-h-0"
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <label htmlFor="conversorInput" className="w-full h-full cursor-pointer block">
            <input
              id="conversorInput"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleImage(e.target.files[0]);
                e.target.value = "";
              }}
            />
            <div className="h-full w-full flex flex-col gap-2 items-center justify-center pointer-events-none p-2">
              {preview ? (
                <>
                  <img
                    src={preview}
                    alt="Vista previa"
                    className="min-h-0 w-full max-md:max-h-56 md:flex-1 rounded object-contain"
                  />
                  <div className="max-w-full shrink-0 px-1 font-mono text-[11px] text-center" style={{ color: textTheme }}>
                    <div className="truncate max-w-[260px] opacity-70">{filename}</div>
                    <div className="opacity-50">
                      {originalImage?.width}×{originalImage?.height} · {formatBytes(originalSize)} · clic o suelta para cambiarla
                    </div>
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={ImageUp}
                  active={isDragging}
                  title={isDragging ? "¡Suéltala!" : "Suelta, pega o haz clic para buscar"}
                  hint="Convierte a WEBP · JPEG · PNG · AVIF · ICO · Data URL"
                />
              )}
            </div>
          </label>
        </div>

        {preview && (
          <div
            style={{ color: textTheme, borderColor: `${textTheme}30` }}
            className="flex flex-col gap-3 p-3 md:border-l h-full min-h-0 overflow-y-auto"
          >
            <div className="flex items-center gap-2">
              <span className="w-[76px] shrink-0 font-mono text-[11px] uppercase tracking-wider opacity-60">Formato</span>
              <Select value={format} onValueChange={setFormat}>
                <SelectTrigger style={fieldStyle} className="flex-1 font-mono font-bold">
                  <SelectValue placeholder="Formato" />
                </SelectTrigger>
                <SelectContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
                  <SelectItem value="webp">WEBP</SelectItem>
                  <SelectItem value="avif">AVIF</SelectItem>
                  <SelectItem value="jpeg">JPEG</SelectItem>
                  <SelectItem value="png">PNG</SelectItem>
                  <SelectItem value="ico">ICO (favicon)</SelectItem>
                  <SelectItem value="URL">Data URL</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {format === "ico" ? (
              <p className="font-mono text-[11px] opacity-60">
                Genera un favicon de varios tamaños: {ICO_SIZES.join(", ")} px.
              </p>
            ) : (
              <>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-[76px] shrink-0 font-mono text-[11px] uppercase tracking-wider opacity-60">Tamaño</span>
                    <Input
                      aria-label="Ancho"
                      inputMode="numeric"
                      style={fieldStyle}
                      className="w-full text-center p-1 h-8"
                      value={width}
                      onChange={(e) => setW(e.target.value.replace(/[^0-9]/g, ""))}
                    />
                    <button
                      type="button"
                      onClick={() => setLockRatio((v) => !v)}
                      aria-pressed={lockRatio}
                      title={lockRatio ? "Proporción bloqueada" : "Proporción libre"}
                      className="shrink-0 rounded-[3px] p-1 hover:bg-white/10"
                    >
                      {lockRatio ? <IconLink size={16} /> : <IconUnlink size={16} className="opacity-50" />}
                    </button>
                    <Input
                      aria-label="Alto"
                      inputMode="numeric"
                      style={fieldStyle}
                      className="w-full text-center p-1 h-8"
                      value={height}
                      onChange={(e) => setH(e.target.value.replace(/[^0-9]/g, ""))}
                    />
                  </div>
                  <div className="mt-1 flex gap-1 pl-[84px]">
                    {SCALES.map((s) => {
                      const sw = Math.round((originalImage.width * s) / 100);
                      const active = w === sw && h === Math.round((originalImage.height * s) / 100);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            setWidth(String(sw));
                            setHeight(String(Math.round((originalImage.height * s) / 100)));
                          }}
                          style={active ? { backgroundColor: textTheme, color: theme } : { outline: `1px solid ${textTheme}40` }}
                          className="flex-1 rounded-[3px] py-0.5 font-mono text-[10px] font-bold"
                        >
                          {s}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(LOSSY.includes(format) || format === "URL") && (
                  <div>
                    <div className="flex justify-between font-mono text-[11px] uppercase tracking-widest opacity-60">
                      <span>Calidad</span>
                      <span>{quality}</span>
                    </div>
                    <Slider value={[quality]} min={10} max={100} step={1} onValueChange={(v) => setQuality(v[0])} />
                  </div>
                )}

                <div className="rounded-[4px] bg-black/40 px-2 py-1.5 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="opacity-60">Original</span>
                    <span>{formatBytes(originalSize)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-60">Resultado (est.)</span>
                    <span>
                      {estimate ? formatBytes(estimate.size) : "…"}
                      {savings !== null && (
                        <b className="ml-2" style={{ color: savings >= 0 ? "#4ade80" : "#fb923c" }}>
                          {savings >= 0 ? `−${savings}%` : `+${-savings}%`}
                        </b>
                      )}
                    </span>
                  </div>
                  {unsupported && (
                    <div className="mt-1 text-amber-300">
                      ⚠ Este navegador no puede codificar {format.toUpperCase()}; se guardará como{" "}
                      {estimate.type.split("/")[1].toUpperCase()}.
                    </div>
                  )}
                </div>
              </>
            )}

            <Button
              onClick={format === "URL" ? copyDataURL : download}
              style={{ color: theme, backgroundColor: textTheme }}
              className="mt-auto hover:opacity-80 w-full font-bold"
            >
              {format === "URL" ? (
                <>
                  COPIAR DATA URL <IconClipboard size={18} />
                </>
              ) : (
                <>
                  DESCARGAR <IconDeviceFloppy size={18} />
                </>
              )}
            </Button>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
}
