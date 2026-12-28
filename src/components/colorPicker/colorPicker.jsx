"use client";
import { IconColorPicker, IconCopy, IconDownload } from "@tabler/icons-react";
import React, { useRef, useState, useEffect } from "react";
import { Button } from "../ui/button";
import toast from "react-hot-toast";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { BrushCleaningIcon, ClipboardPaste } from "lucide-react";
import EmptyState from "@/components/ui/emptyState";

const MAX_RECENT = 8;
const ZOOM_SIZE = 100;

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const rgbToHsl = (r, g, b) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
};

const toFormats = (hex) => {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  return [
    { label: "HEX", value: hex },
    { label: "RGB", value: `rgb(${r}, ${g}, ${b})` },
    { label: "HSL", value: `hsl(${h}, ${s}%, ${l}%)` },
  ];
};

const isEditable = (el) =>
  el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export default function ImageColorPicker({ theme, textTheme }) {
  const canvasRef = useRef(null);
  const zoomCanvasRef = useRef(null);
  const fileRef = useRef(null);
  const [image, setImage] = useState(null);
  const [format, setFormat] = useState("webp");
  const [color, setColor] = useState(null);
  const [recent, setRecent] = useState([]);
  const [zoom, setZoom] = useState(3);
  const [showZoom, setShowZoom] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [hasEyeDropper, setHasEyeDropper] = useState(false);

  useEffect(() => setHasEyeDropper(typeof window !== "undefined" && "EyeDropper" in window), []);

  const reset = () => {
    setImage(null);
    setColor(null);
    setZoom(3);
    setShowZoom(false);
    setZoomPos({ x: 0, y: 0 });
  };

  const copyText = async (text, swatch = color) => {
    try {
      await navigator.clipboard.writeText(text);
      toast((t) => (
        <span className="flex items-center justify-center gap-3">
          <span className="h-4 w-4 rounded-[3px] border border-white/30" style={{ backgroundColor: swatch }} />
          Copiado <b className="font-mono">{text}</b>
        </span>
      ));
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  // Elegir un color: lo guarda en recientes y copia el HEX (como antes)
  const pick = (hex) => {
    setColor(hex);
    setRecent((prev) => [hex, ...prev.filter((c) => c !== hex)].slice(0, MAX_RECENT));
    copyText(hex, hex);
  };

  const loadFile = (file) => {
    if (!file || !file.type.startsWith("image/")) {
      if (file) toast.error("Ese archivo no es una imagen");
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      setImage((prev) => {
        if (prev?.src?.startsWith("blob:")) URL.revokeObjectURL(prev.src);
        return img;
      });
    };
    img.src = url;
  };

  // Pegar imagen (Ctrl/⌘ V). No interfiere si estás escribiendo en un campo.
  useEffect(() => {
    const handlePaste = (e) => {
      if (isEditable(document.activeElement)) return;
      for (const item of e.clipboardData?.items ?? []) {
        if (item.type.startsWith("image/")) {
          loadFile(item.getAsFile());
          break;
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  useEffect(() => {
    if (image && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      canvas.width = image.width;
      canvas.height = image.height;
      ctx.drawImage(image, 0, 0);
    }
  }, [image]);

  // Zoom con la rueda: listener nativo no pasivo en el propio canvas.
  // Así solo bloquea el scroll mientras el cursor está encima y se limpia solo al desmontar.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!image || !canvas) return;
    const onWheel = (e) => {
      e.preventDefault();
      setZoom((z) => Math.min(Math.max(z + (e.deltaY < 0 ? 0.5 : -0.5), 1), 20));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [image]);

  const toCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    return {
      mouseX,
      mouseY,
      x: Math.floor(mouseX * (canvas.width / rect.width)),
      y: Math.floor(mouseY * (canvas.height / rect.height)),
    };
  };

  const drawZoom = (e) => {
    if (!canvasRef.current || !zoomCanvasRef.current) return;
    const { mouseX, mouseY, x, y } = toCanvasCoords(e);
    setZoomPos({ x: mouseX, y: mouseY });

    const zoomCtx = zoomCanvasRef.current.getContext("2d");
    const sample = ZOOM_SIZE / zoom;
    zoomCtx.imageSmoothingEnabled = false;
    zoomCtx.clearRect(0, 0, ZOOM_SIZE, ZOOM_SIZE);
    zoomCtx.drawImage(canvasRef.current, x - sample / 2, y - sample / 2, sample, sample, 0, 0, ZOOM_SIZE, ZOOM_SIZE);

    const c = ZOOM_SIZE / 2;
    zoomCtx.strokeStyle = "#fff";
    zoomCtx.lineWidth = 3;
    zoomCtx.beginPath();
    zoomCtx.moveTo(c, c - 7);
    zoomCtx.lineTo(c, c + 7);
    zoomCtx.moveTo(c - 7, c);
    zoomCtx.lineTo(c + 7, c);
    zoomCtx.stroke();
    zoomCtx.strokeStyle = "#000";
    zoomCtx.lineWidth = 1;
    zoomCtx.stroke();
  };

  // Redibuja la lupa al cambiar el zoom con la rueda
  const lastMoveRef = useRef(null);
  useEffect(() => {
    if (showZoom && lastMoveRef.current) drawZoom(lastMoveRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  const handleClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { x, y } = toCanvasCoords(e);
    const [r, g, b] = canvas.getContext("2d", { willReadFrequently: true }).getImageData(x, y, 1, 1).data;
    pick(`#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase()}`);
  };

  const pickFromScreen = async () => {
    try {
      const result = await new window.EyeDropper().open();
      pick(result.sRGBHex.toUpperCase());
    } catch {
      // El usuario canceló con Esc
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const link = document.createElement("a");
    link.download = `${Date.now()}.${format}`;
    link.href = canvasRef.current.toDataURL(`image/${format}`);
    link.click();
  };

  const dropProps = {
    onDragOver: (e) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e) => {
      e.preventDefault();
      setDragging(false);
      loadFile(e.dataTransfer.files?.[0]);
    },
  };

  const formats = color ? toFormats(color) : [];

  return (
    <div
      {...dropProps}
      style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90` }}
      className="flex flex-col h-full rounded-xl overflow-hidden"
    >
      <div style={{ backgroundColor: theme }} className="relative h-14 shrink-0 items-center justify-center flex px-2 w-full">
        <div className="w-24 flex items-center">
          {hasEyeDropper && (
            <button
              type="button"
              onClick={pickFromScreen}
              title="Toma un color de cualquier parte de la pantalla"
              aria-label="Tomar de la pantalla"
              style={{ color: textTheme }}
              className="flex items-center gap-1 rounded-[3px] p-2 font-mono text-[10px] uppercase tracking-wider hover:bg-white/10 active:scale-95"
            >
              <IconColorPicker size={22} />
              <span className="hidden lg:inline">pantalla</span>
            </button>
          )}
        </div>
        <div className="ft-title text-xl w-full font-bold uppercase flex justify-center items-center">SELECTOR DE COLOR</div>
        <div className="w-24 flex justify-end">
          <button
            type="button"
            aria-label="limpiar"
            onClick={reset}
            className="active:scale-110 duration-200 flex justify-center items-center p-2 rounded hover:opacity-80"
          >
            <BrushCleaningIcon color={textTheme} size={26} />
          </button>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          loadFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="w-full flex-1 min-h-0 flex items-center justify-center" style={{ color: theme }}>
        {image ? (
          <div className="grid grid-cols-[3fr_2fr] h-full w-full">
            {/* La imagen ocupa toda la columna (unidades del contenedor) */}
            <div className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden p-2" style={{ containerType: "size" }}>
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  onMouseMove={(e) => {
                    lastMoveRef.current = { clientX: e.clientX, clientY: e.clientY };
                    setShowZoom(true);
                    drawZoom(e);
                  }}
                  onMouseLeave={() => setShowZoom(false)}
                  onClick={handleClick}
                  className="block"
                  style={{ cursor: "crosshair", border: `1px solid ${theme}`, maxWidth: "100cqw", maxHeight: "100cqh" }}
                />
                <canvas
                  ref={zoomCanvasRef}
                  width={ZOOM_SIZE}
                  height={ZOOM_SIZE}
                  style={{
                    position: "absolute",
                    top: zoomPos.y - 50,
                    left: zoomPos.x + 20,
                    width: ZOOM_SIZE,
                    height: ZOOM_SIZE,
                    pointerEvents: "none",
                    zIndex: 10,
                    visibility: showZoom ? "visible" : "hidden",
                    borderRadius: 4,
                    border: `2px solid ${textTheme}`,
                    boxShadow: "0 6px 20px rgba(0,0,0,.6)",
                  }}
                />
                <div
                  className="absolute right-2 top-2 rounded-[3px] bg-black/70 px-1.5 py-0.5 font-mono text-[11px] font-bold"
                  style={{ color: textTheme }}
                >
                  ×{zoom.toFixed(1)}
                </div>
              </div>
            </div>

            <div
              style={{ borderLeft: `2px solid ${theme}`, color: textTheme }}
              className="flex flex-col gap-3 p-3 min-h-0 overflow-y-auto"
            >
              {/* Color actual en 3 formatos */}
              <div className="flex items-center gap-3">
                <div
                  className="h-12 w-12 shrink-0 rounded-[4px] border border-white/30"
                  style={{
                    background: color ?? "repeating-conic-gradient(#333 0 25%, #111 0 50%) 50% / 12px 12px",
                    boxShadow: color ? `0 0 18px -4px ${color}` : undefined,
                  }}
                />
                <div className="font-mono text-[11px] uppercase tracking-widest text-ft-ink/50">
                  {color ? "clic en un valor para copiarlo" : "haz clic en la imagen"}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                {(formats.length ? formats : [{ label: "HEX" }, { label: "RGB" }, { label: "HSL" }]).map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    disabled={!f.value}
                    onClick={() => copyText(f.value)}
                    className="group flex items-center gap-2 rounded-[3px] bg-black/40 px-2 py-1.5 text-left font-mono text-xs hover:bg-black/70 disabled:opacity-40"
                  >
                    <span className="w-8 text-ft-ink/40">{f.label}</span>
                    <span className="flex-1 truncate">{f.value ?? "—"}</span>
                    <IconCopy size={14} className="opacity-0 group-hover:opacity-70" />
                  </button>
                ))}
              </div>

              {recent.length > 0 && (
                <div>
                  <div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-ft-ink/40">recientes</div>
                  <div className="flex flex-wrap gap-1.5">
                    {recent.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={c}
                        aria-label={`Seleccionar ${c}`}
                        onClick={() => pick(c)}
                        className="h-6 w-6 rounded-[3px] border border-white/25 transition-transform hover:scale-110"
                        style={{ backgroundColor: c, outline: c === color ? `2px solid ${textTheme}` : undefined }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-auto flex flex-col gap-1.5 pt-2 border-t border-white/10">
                <span className="font-mono text-[10px] uppercase tracking-widest" style={{ color: textTheme, opacity: 0.6 }}>
                  Descargar la imagen como
                </span>
                <div className="flex items-center gap-2">
                <Select value={format} onValueChange={setFormat}>
                  <SelectTrigger
                    style={{ color: textTheme, border: `1px solid ${theme}`, backgroundColor: theme }}
                    className="w-[90px] font-bold font-mono text-xs"
                    aria-label="Formato de la imagen a descargar"
                  >
                    <SelectValue placeholder="Formato" />
                  </SelectTrigger>
                  <SelectContent style={{ color: textTheme, backgroundColor: theme }}>
                    <SelectItem value="webp">WEBP</SelectItem>
                    <SelectItem value="jpeg">JPEG</SelectItem>
                    <SelectItem value="png">PNG</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  style={{ color: theme, backgroundColor: textTheme }}
                  className="flex-1 hover:opacity-80 font-bold"
                  onClick={handleDownload}
                  title="Descargar la imagen en el formato elegido"
                >
                  <IconDownload /> DESCARGAR
                </Button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full h-full p-4 text-left"
            aria-label="Abrir una imagen"
          >
            <EmptyState
              icon={ClipboardPaste}
              active={dragging}
              title={dragging ? "¡Suéltala!" : "Pega, suelta o haz clic para abrir una imagen"}
              hint={
                <>
                  Copia cualquier imagen y pulsa <span className="ft-kbd">⌘ V</span> /{" "}
                  <span className="ft-kbd">Ctrl V</span>
                  {hasEyeDropper && <> · o usa el selector de pantalla ↖</>}
                </>
              }
            />
          </button>
        )}
      </div>
    </div>
  );
}
