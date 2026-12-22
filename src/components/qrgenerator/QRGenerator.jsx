"use client";
import { useRef, useState, useEffect, useMemo } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { BrushCleaningIcon } from "lucide-react";
import { IconCopy, IconDownload } from "@tabler/icons-react";
import toast from "react-hot-toast";
import styles from "../style.module.css";
import dynamic from "next/dynamic";
import { IconArrowsMaximize, IconArrowsMinimize } from "@tabler/icons-react";
import { useIsMobile } from "@/hooks/useIsMobile";

const QrReader = dynamic(() => import("./QrReader"), { ssr: false });
const QrBatch = dynamic(() => import("./QrBatch"), { ssr: false });
const MODES = [
  ["create", "Crear"],
  ["read", "Leer"],
  ["batch", "Lote"],
];

const KINDS = [
  { id: "text", label: "URL / Texto" },
  { id: "wifi", label: "WiFi" },
  { id: "email", label: "Correo" },
  { id: "phone", label: "Teléfono" },
];

// Escapa los caracteres especiales del formato WIFI:
const wifiEscape = (v) => v.replace(/([\\;,:"])/g, "\\$1");

const RECENT_KEY = "ft-qr-recent";
// Texto corto para identificar un QR en "Recientes"
const describe = (kind, text, f) =>
  kind === "wifi" ? `WiFi · ${f.ssid}` : kind === "email" ? `Correo · ${f.email}` : kind === "phone" ? `Tel · ${f.phone}` : text;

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

export default function QRGenerator({ theme, textTheme, expanded: expandedProp = false, onToggleExpand }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [mode, setMode] = useState("create");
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

  // QR recientes (se guardan al descargar o copiar; nunca la contraseña del WiFi)
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem(RECENT_KEY));
      if (Array.isArray(r)) setRecent(r);
    } catch {}
  }, []);
  const storeRecent = (next) => {
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {}
  };
  const remember = () => {
    if (!payload) return;
    const safeFields = { ...fields, password: "" };
    const entry = { kind, text, fields: safeFields, label: describe(kind, text, fields), fg: fgColor, bg: bgColor, at: Date.now() };
    storeRecent([entry, ...recent.filter((r) => r.label !== entry.label)].slice(0, 8));
  };
  const restore = (r) => {
    setKind(r.kind);
    if (r.kind === "text") setText(r.text);
    else setFields((f) => ({ ...f, ...r.fields }));
    if (r.fg) setFgColor(r.fg);
    if (r.bg) setBgColor(r.bg);
    if (r.kind === "wifi") toast("Vuelve a escribir la contraseña del WiFi", { icon: "🔒" });
  };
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
    remember();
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
    remember();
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
    remember();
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
          {mode === "read" ? "LECTOR QR" : mode === "batch" ? "QR EN LOTE" : "GENERADOR QR"}
        </div>
        {mode === "create" ? (
          <button
            aria-label="Limpiar"
            onClick={() => reset()}
            className="w-12 h-12 font-bold   flex justify-center items-center p-2 rounded hover:opacity-80"
          >
            <BrushCleaningIcon color={textTheme} size={30} />
          </button>
        ) : (
          <div className="w-12" />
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
      <div style={{ backgroundColor: `${theme}90` }} className="flex shrink-0 gap-1 px-2 pt-2" role="tablist" aria-label="Modo">
        {MODES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => setMode(id)}
            style={mode === id ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` }}
            className="rounded-[3px] px-2.5 py-1 font-mono text-[11px] font-bold uppercase"
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "read" && (
        <div style={{ backgroundColor: `${theme}90` }} className="flex min-h-0 flex-1 flex-col">
          <QrReader theme={theme} textTheme={textTheme} expanded={expanded} />
        </div>
      )}
      {mode === "batch" && (
        <div style={{ backgroundColor: `${theme}90` }} className="flex min-h-0 flex-1 flex-col">
          <QrBatch theme={theme} textTheme={textTheme} fgColor={fgColor} bgColor={bgColor} size={size} expanded={expanded} />
        </div>
      )}
      {/* Izquierda: opciones (con su propio scroll). Derecha: el QR se
          ajusta al espacio y los botones quedan siempre visibles. */}
      <div
        style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90` }}
        className={`min-h-0 flex-1 gap-2 p-2 ${mode === "create" ? "flex" : "hidden"}`}
      >
        <div className={`flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto pr-1 ${styles.scrollContainer}`} style={{ "--theme": textTheme }}>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Tipo de contenido del QR">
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
          <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm font-bold">
            <label htmlFor="QRSize">Tamaño</label>
            <div className="flex items-center gap-1">
              <Input
                id="QRSize"
                type="text"
                inputMode="numeric"
                style={FIELD}
                value={size}
                onChange={(e) => {
                  const sanitized = e.target.value.replace(/[^0-9]/g, "");
                  const val = Number(sanitized);
                  setSize(!sanitized ? 0 : Math.min(val, 2000));
                }}
                className="h-8 w-16 rounded p-1 font-mono"
              />
              <span className="font-mono text-xs opacity-70">px</span>
            </div>

            <span>Colores</span>
            <div className="flex gap-1">
              <input type="color" value={fgColor} aria-label="Color del código" title="Color del código" className="h-8 w-8 cursor-pointer" onChange={(e) => setFgColor(e.target.value)} />
              <input type="color" value={bgColor} aria-label="Color de fondo" title="Color de fondo" className="h-8 w-8 cursor-pointer" onChange={(e) => setBgColor(e.target.value)} />
            </div>

            <span>Logo</span>
            <div className="flex min-w-0 items-center gap-3">
              <label htmlFor="QRLogo" className="shrink-0 cursor-pointer" title="Subir logo">
                {logo ? (
                  <img src={logo.preview} alt="Logo" style={{ border: `1px solid ${textTheme}` }} className="h-9 w-9 rounded object-cover" />
                ) : (
                  <div style={{ color: textTheme, border: `1px solid ${textTheme}` }} className="flex h-9 w-9 items-center justify-center rounded bg-black font-mono text-[9px]">
                    LOGO
                  </div>
                )}
              </label>
              <input id="QRLogo" type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              <div className="min-w-0 flex-1">
                <span className="font-mono text-[10px] font-normal opacity-70">Tamaño {logoSize}%</span>
                <Slider style={textTheme} disabled={!logo} value={[logoSize]} track="red" onValueChange={(v) => setLogoSize(v[0])} max={50} aria-label="Tamaño del logo" />
              </div>
            </div>
          </div>
          {recent.length > 0 && (
            <div className="mt-1">
              <div className="ft-section-label !mb-1.5">Recientes</div>
              <div className="flex flex-col gap-1">
                {recent.map((r, idx) => (
                  <div key={r.label + r.at} style={{ animationDelay: `${idx * 35}ms`, border: `1px solid ${textTheme}25` }} className="ft-rise group flex items-center gap-2 rounded-[4px] bg-black/40 pr-1">
                    <button type="button" onClick={() => restore(r)} title="Volver a cargar este QR" className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left font-mono text-[11px]">
                      <span className="h-3 w-3 shrink-0 rounded-[2px]" style={{ backgroundColor: r.fg, outline: `2px solid ${r.bg}` }} />
                      <span className="truncate">{r.label}</span>
                    </button>
                    <button type="button" onClick={() => storeRecent(recent.filter((x) => x !== r))} aria-label={`Quitar ${r.label} de recientes`} className="shrink-0 rounded-[3px] px-1 text-xs opacity-0 transition-opacity hover:bg-white/10 group-hover:opacity-70">
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex min-h-0 w-[42%] shrink-0 flex-col items-center gap-2">
          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
            <canvas
              ref={canvasRef}
              className="h-full max-h-full w-full max-w-full rounded object-contain"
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
            <p className="max-w-full text-center font-mono text-[10px] text-amber-300">⚠ {colorWarning}</p>
          )}
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5">
            <Button
              style={{ color: theme, backgroundColor: textTheme }}
              onClick={downloadPNG}
              disabled={!payload}
              className="h-8 px-2.5 text-xs font-bold hover:opacity-80"
            >
              <IconDownload size={16} /> PNG
            </Button>
            <Button
              style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
              onClick={copyPNG}
              disabled={!payload}
              title="Copiar imagen del QR"
              aria-label="Copiar imagen del QR"
              className="h-8 px-2 font-bold hover:opacity-80"
            >
              <IconCopy size={16} />
            </Button>
            <Button
              style={{ color: theme, backgroundColor: textTheme }}
              onClick={downloadSVG}
              disabled={!svgData || !payload}
              className="h-8 px-2.5 text-xs font-bold hover:opacity-80"
            >
              <IconDownload size={16} /> SVG
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
