"use client";
import { useRef, useState, useEffect, useMemo } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { BrushCleaningIcon } from "lucide-react";
import { IconCopy, IconDownload } from "@tabler/icons-react";
import toast from "react-hot-toast";

const KINDS = [
  { id: "text", label: "URL / Texto" },
  { id: "wifi", label: "WiFi" },
  { id: "email", label: "Correo" },
  { id: "phone", label: "Teléfono" },
];

// Escapa los caracteres especiales del formato WIFI:
const wifiEscape = (v) => v.replace(/([\\;,:"])/g, "\\$1");

function buildPayload(kind, text, f) {
  switch (kind) {
    case "wifi":
      if (!f.ssid) return "";
      return `WIFI:T:${f.security};S:${wifiEscape(f.ssid)};${
        f.security !== "nopass" ? `P:${wifiEscape(f.password)};` : ""
      }${f.hidden ? "H:true;" : ""};`;
    case "email": {
      if (!f.email) return "";
      const q = new URLSearchParams();
      if (f.subject) q.set("subject", f.subject);
      if (f.body) q.set("body", f.body);
      const qs = q.toString().replace(/\+/g, "%20");
      return `mailto:${f.email}${qs ? `?${qs}` : ""}`;
    }
    case "phone":
      return f.phone ? `tel:${f.phone.replace(/[^\d+]/g, "")}` : "";
    default:
      return text.trim();
  }
}

// Luminancia relativa (WCAG) para avisar si el QR no se podrá escanear
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};

export default function QRGenerator({ theme, textTheme }) {
  const canvasRef = useRef(null);
  const [text, setText] = useState("https://fasttools.vercel.app");
  const [size, setSize] = useState(512);
  const [fgColor, setFgColor] = useState("#000000");
  const [bgColor, setBgColor] = useState("#ffffff");

  const [logo, setLogo] = useState(null);
  const [logoSize, setLogoSize] = useState(20);
  const [svgData, setSvgData] = useState(null);
  const logoImgRef = useRef(null);
  const [kind, setKind] = useState("text");
  const [fields, setFields] = useState({
    ssid: "",
    password: "",
    security: "WPA",
    hidden: false,
    email: "",
    subject: "",
    body: "",
    phone: "",
  });
  const setField = (k) => (e) =>
    setFields((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const payload = useMemo(() => buildPayload(kind, text, fields), [kind, text, fields]);
  const qrSize = Math.min(Math.max(size || 0, 64), 2000);

  const lf = luminance(fgColor);
  const lb = luminance(bgColor);
  const contrast = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
  const colorWarning =
    lf > lb ? "Colores invertidos: muchos lectores no leen QR claros sobre fondo oscuro" : contrast < 3 ? "Contraste bajo: puede que no se escanee" : null;

  const reset = () => {
    setText("");
    setKind("text");
    setSize(512);
    setFgColor("#000000");
    setBgColor("#ffffff");
    setLogo(null);
    setLogoSize(20);
    setSvgData(null);
    logoImgRef.current = null;
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const preview = URL.createObjectURL(file);

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result;
      const img = new Image();
      img.src = base64;
      img.onload = () => {
        logoImgRef.current = img;
        setLogo({ file, preview, base64 });
      };
    };

    reader.readAsDataURL(file);
  };

  const generatePNG = async () => {
    const size = qrSize;
    const canvas = canvasRef.current;
    if (!payload) {
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    try {
      const ctx = canvas.getContext("2d");
      canvas.width = size;
      canvas.height = size;

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, size, size);

      const dataUrl = await QRCode.toDataURL(payload, {
        width: size,
        margin: 1,
        errorCorrectionLevel: "H",
        color: {
          dark: fgColor,
          light: bgColor,
        },
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise((res) => (img.onload = res));
      ctx.drawImage(img, 0, 0, size, size);

      if (logo?.base64 && logoImgRef.current) {
        const logoImg = logoImgRef.current;
        const maxLogoPx = (size * logoSize) / 100;
        const padding = maxLogoPx * 0.08;

        // Calcular dimensiones preservando aspect ratio
        const aspectRatio = logoImg.width / logoImg.height;
        let logoWidth, logoHeight;

        if (aspectRatio > 1) {
          // Imagen más ancha que alta
          logoWidth = maxLogoPx;
          logoHeight = maxLogoPx / aspectRatio;
        } else {
          // Imagen más alta que ancha o cuadrada
          logoHeight = maxLogoPx;
          logoWidth = maxLogoPx * aspectRatio;
        }

        // Fondo con padding uniforme alrededor del logo
        const bgWidth = logoWidth + padding * 2;
        const bgHeight = logoHeight + padding * 2;
        const bgX = (size - bgWidth) / 2;
        const bgY = (size - bgHeight) / 2;

        // Dibujar fondo blanco
        ctx.fillStyle = bgColor;
        ctx.fillRect(bgX, bgY, bgWidth, bgHeight);

        // Centrar logo dentro del fondo
        const logoX = bgX + padding;
        const logoY = bgY + padding;

        ctx.drawImage(logoImg, logoX, logoY, logoWidth, logoHeight);
      }
    } catch {
    }
  };

  const copyPNG = () => {
    canvasRef.current.toBlob(async (blob) => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast.success("QR copiado como imagen");
      } catch {
        toast.error("Tu navegador no puede copiar imágenes");
      }
    }, "image/png");
  };

  const downloadPNG = () => {
    const url = canvasRef.current.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "qr.png";
    a.click();
  };

  const generateSVG = async () => {
    const size = qrSize;
    if (!payload) return setSvgData(null);
    try {
      const svg = await QRCode.toString(payload, {
        type: "svg",
        width: size,
        margin: 1,
        errorCorrectionLevel: "H",
        color: {
          dark: fgColor,
          light: bgColor,
        },
      });

      // Si no hay logo → guardar SVG normal
      if (!logo || !logoImgRef.current) {
        setSvgData(svg);
        return;
      }

      const logoImg = logoImgRef.current;
      const maxLogoPx = (size * logoSize) / 100;
      const padding = maxLogoPx * 0.08;

      // cálculos del logo
      const aspectRatio = logoImg.width / logoImg.height;
      let logoWidth, logoHeight;

      if (aspectRatio > 1) {
        logoWidth = maxLogoPx;
        logoHeight = maxLogoPx / aspectRatio;
      } else {
        logoHeight = maxLogoPx;
        logoWidth = maxLogoPx * aspectRatio;
      }

      const bgWidth = logoWidth + padding * 2;
      const bgHeight = logoHeight + padding * 2;
      const bgX = (size - bgWidth) / 2;
      const bgY = (size - bgHeight) / 2;

      const logoX = bgX + padding;
      const logoY = bgY + padding;

      // insertar rect + logo en el SVG
      const patchedSVG = svg.replace(
        /<\/svg>\s*$/i,
        `
        <rect 
          x="${bgX}" 
          y="${bgY}" 
          width="${bgWidth}" 
          height="${bgHeight}" 
          rx="8"
          fill="${bgColor}" 
        />
        <image
          href="${logo.base64}"
          width="${logoWidth}"
          height="${logoHeight}"
          x="${logoX}"
          y="${logoY}"
          preserveAspectRatio="xMidYMid meet"
        />
      </svg>`
      );

      setSvgData(patchedSVG);
    } catch (err) {
      console.error("No se pudo generar el SVG", err);
    }
  };

  const downloadSVG = () => {
    const blob = new Blob([svgData], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "qr.svg";
    a.click();
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      generatePNG();
      generateSVG();
    }, 200);

    return () => clearTimeout(timeout);
  }, [payload, qrSize, fgColor, bgColor, logo, logoSize]);

  const FIELD = { backgroundColor: theme, color: textTheme, border: `1px solid ${textTheme}` };

  return (
    <div
      style={{ border: `2px solid ${theme}` }}
      className={`bg-black/30 flex flex-col h-full border- rounded-xl overflow-hidden`}
    >
      <div
        style={{
          backgroundColor: theme,
        }}
        className={`relative flex h-14 items-center justify-center px-2  w-full`}
      >
        <div className="w-12 p-2"></div>
        <div className="ft-title text-xl  w-full font-bold uppercase flex justify-center items-center">
          GENERADOR QR
        </div>
        <button
          aria-label="limpiar"
          onClick={() => reset()}
          className="w-12 h-12 font-bold   flex justify-center items-center p-2 rounded hover:opacity-80"
        >
          <BrushCleaningIcon color={textTheme} size={30} />
        </button>
      </div>
      <div
        style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90` }}
        className="grid grid-cols-2 grid-rows-[6fr_1fr] md:grid-rows-[3fr_1fr] w-full h-full items-center justify-center gap-2"
      >
        <div className="flex flex-col md:p-2 gap-2 items-center justify-center h-full w-full">
          <div className="flex flex-wrap justify-center gap-1" role="tablist" aria-label="Tipo de contenido del QR">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                aria-selected={kind === k.id}
                onClick={() => setKind(k.id)}
                style={
                  kind === k.id
                    ? { backgroundColor: textTheme, color: theme }
                    : { color: textTheme, outline: `1px solid ${textTheme}40` }
                }
                className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-wider"
              >
                {k.label}
              </button>
            ))}
          </div>
          {kind === "text" && (
            <Input
              style={FIELD}
              value={text}
              aria-label="Texto o URL"
              onChange={(e) => setText(e.target.value)}
              placeholder="https://fasttools.vercel.app"
            />
          )}
          {kind === "wifi" && (
            <div className="grid w-full grid-cols-2 gap-1">
              <Input style={FIELD} value={fields.ssid} onChange={setField("ssid")} placeholder="Nombre de la red (SSID)" aria-label="SSID" />
              <Input
                style={FIELD}
                value={fields.password}
                onChange={setField("password")}
                placeholder="Contraseña"
                aria-label="Contraseña del WiFi"
                disabled={fields.security === "nopass"}
              />
              <select
                value={fields.security}
                onChange={setField("security")}
                aria-label="Seguridad"
                style={FIELD}
                className="h-9 rounded-[3px] px-2 font-mono text-xs"
              >
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Abierta (sin contraseña)</option>
              </select>
              <label className="flex items-center gap-2 font-mono text-xs">
                <input type="checkbox" checked={fields.hidden} onChange={setField("hidden")} /> Red oculta
              </label>
            </div>
          )}
          {kind === "email" && (
            <div className="grid w-full grid-cols-1 gap-1">
              <Input style={FIELD} type="email" value={fields.email} onChange={setField("email")} placeholder="para@ejemplo.com" aria-label="Correo" />
              <Input style={FIELD} value={fields.subject} onChange={setField("subject")} placeholder="Asunto (opcional)" aria-label="Asunto" />
              <Input style={FIELD} value={fields.body} onChange={setField("body")} placeholder="Mensaje (opcional)" aria-label="Mensaje" />
            </div>
          )}
          {kind === "phone" && (
            <Input style={FIELD} type="tel" value={fields.phone} onChange={setField("phone")} placeholder="+51 999 999 999" aria-label="Teléfono" />
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 grid-rows-1 w-full items-center justify-center">
            <div className=" flex md:grid md:grid-cols-2 md:grid-rows-2 w-full gap-1 md:gap-4 justify-center items-center">
              <label className="text-sm md:block hidden  font-bold">
                Tamaño (px):
              </label>
              <Input
                type="text"
                style={{
                  color: textTheme,
                  border: `1px solid ${textTheme}`,
                  backgroundColor: theme,
                }}
                value={size}
                onChange={(e) => {
                  const sanitized = e.target.value.replace(/[^0-9]/g, "");
                  const val = Number(sanitized);
                  if (!sanitized) {
                    setSize(0);
                  } else if (val > 2000) {
                    setSize(2000);
                  } else {
                    setSize(val);
                  }
                }}
                className="border rounded p-1 w-16"
              />
              <span className="md:hidden  font-bold">px</span>

              <label className="hidden md:block  font-bold">Colores:</label>
              <div className="flex">
                <input
                  type="color"
                  value={fgColor}
                  className="w-8 h-8"
                  onChange={(e) => setFgColor(e.target.value)}
                />
                <input
                  type="color"
                  value={bgColor}
                  className="w-8 h-8 p-0 m-0"
                  onChange={(e) => setBgColor(e.target.value)}
                />
              </div>
            </div>

            <div className="md:col-span-1 col-span-2 flex flex-col items-center gap-4 justify-center px-4">
              <div className="flex gap-4 items-center justify-center">
                <span className="text-sm  font-bold hidden md:block">
                  Logo:
                </span>
                <label htmlFor="QRLogo">
                  {logo ? (
                    <img
                      src={logo.preview}
                      style={{
                        border: `1px solid ${theme}`,
                      }}
                      className="w-12 h-12 rounded border object-cover"
                    />
                  ) : (
                    <div
                      style={{
                        color: textTheme,
                        border: `1px solid ${textTheme}`,
                      }}
                      className="bg-black h-12 w-12 flex justify-center items-center p-4 text-xs border-2 rounded"
                    >
                      LOGO
                    </div>
                  )}
                </label>

                <input
                  id="QRLogo"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
              </div>

              <div className="w-full">
                <label className="text-sm  font-bold">
                  Tamaño del logo: {logoSize}%
                </label>
                <Slider
                  style={textTheme}
                  disabled={!logo}
                  value={[logoSize]}
                  track="red"
                  onValueChange={(v) => setLogoSize(v[0])}
                  max={50}
                />
              </div>
            </div>
          </div>
        </div>
        <div className="h-full w-full md:row-span-2 flex flex-col gap-2 justify-center items-center p-2">
          <div className="relative">
            <canvas
              ref={canvasRef}
              className="max-h-40 md:max-h-64 max-w-full rounded"
              style={{ visibility: payload ? "visible" : "hidden" }}
            />
            {!payload && (
              <div className="absolute inset-0 flex items-center justify-center text-center font-mono text-xs text-white/50">
                Completa los campos
                <br />
                para generar un QR
              </div>
            )}
          </div>
          {colorWarning && payload && (
            <p className="max-w-[240px] text-center font-mono text-[10px] text-amber-300">⚠ {colorWarning}</p>
          )}
        </div>
        <div className="col-span-2 md:col-span-1 flex flex-wrap gap-2 px-2 items-center justify-center">
          <Button
            style={{ color: theme, backgroundColor: textTheme }}
            onClick={downloadPNG}
            disabled={!payload}
            className="hover:opacity-80 font-bold ease-in-out hover:scale-105"
          >
            <IconDownload size={18} /> PNG
          </Button>
          <Button
            style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
            onClick={copyPNG}
            disabled={!payload}
            title="Copiar imagen del QR"
            aria-label="Copiar imagen del QR"
            className="hover:opacity-80 font-bold px-3"
          >
            <IconCopy size={18} />
          </Button>

          <Button
            style={{ color: theme, backgroundColor: textTheme }}
            onClick={downloadSVG}
            className="hover:opacity-80 font-bold ease-in-out hover:scale-105"
            disabled={!svgData || !payload}
          >
            <IconDownload size={18} /> SVG
          </Button>
        </div>
      </div>
    </div>
  );
}
