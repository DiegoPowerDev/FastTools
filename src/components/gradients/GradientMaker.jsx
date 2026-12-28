"use client";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  IconArrowsExchange,
  IconCopy,
  IconDeviceFloppy,
  IconDice5,
  IconPlus,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import styles from "../style.module.css";
import { IconArrowsMaximize, IconArrowsMinimize, IconDownload } from "@tabler/icons-react";
import { useIsMobile } from "@/hooks/useIsMobile";

/* ---------- utilidades ---------- */
const clean = (c) => String(c || "").trim().replace(/^#+/, "").toLowerCase();
const isHex = (c) => /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean(c));
const full = (c) => {
  const v = clean(c);
  return v.length === 3 ? v.split("").map((x) => x + x).join("") : v;
};
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const uid = () => Math.random().toString(36).slice(2, 9);

const TYPES = [
  { id: "linear", label: "Lineal" },
  { id: "radial", label: "Radial" },
  { id: "conic", label: "Cónico" },
];
const MAX_STOPS = 8;
const MAX_SAVED = 30;

const PRESETS = [
  { type: "linear", angle: 135, stops: [["ff0080", 0], ["7928ca", 100]] },
  { type: "linear", angle: 90, stops: [["00dbde", 0], ["fc00ff", 100]] },
  { type: "linear", angle: 160, stops: [["0f2027", 0], ["203a43", 50], ["2c5364", 100]] },
  { type: "radial", angle: 0, stops: [["fdbb2d", 0], ["b21f1f", 60], ["1a2a6c", 100]] },
  { type: "conic", angle: 0, stops: [["f72585", 0], ["4cc9f0", 50], ["f72585", 100]] },
  { type: "linear", angle: 45, stops: [["43e97b", 0], ["38f9d7", 100]] },
];

const withIds = (g) => ({ ...g, stops: g.stops.map(([c, p]) => ({ id: uid(), c, p })) });
export const toCss = (g) => {
  const stops = [...g.stops]
    .sort((a, b) => a.p - b.p)
    .map((s) => `#${full(s.c)} ${Math.round(s.p)}%`)
    .join(", ");
  if (g.type === "radial") return `radial-gradient(circle at center, ${stops})`;
  if (g.type === "conic") return `conic-gradient(from ${g.angle}deg at center, ${stops})`;
  return `linear-gradient(${g.angle}deg, ${stops})`;
};
// Forma guardada (compacta, sin ids)
const toSaved = (g) => ({ type: g.type, angle: g.angle, stops: g.stops.map((s) => [full(s.c), Math.round(s.p)]) });
const randomHex = () => Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");

// Clases de Tailwind nativas (solo lineal de 2–3 colores en ángulos de 45°)
const TW_DIR = { 0: "t", 45: "tr", 90: "r", 135: "br", 180: "b", 225: "bl", 270: "l", 315: "tl", 360: "t" };
function tailwindNative(g) {
  if (g.type !== "linear" || g.stops.length > 3 || TW_DIR[g.angle] == null) return null;
  const st = [...g.stops].sort((a, b) => a.p - b.p);
  const parts = [`bg-gradient-to-${TW_DIR[g.angle]}`, `from-[#${full(st[0].c)}]`];
  if (st.length === 3) parts.push(`via-[#${full(st[1].c)}]`);
  parts.push(`to-[#${full(st[st.length - 1].c)}]`);
  return parts.join(" ");
}

function toSvg(g, w = 1920, h = 1080) {
  const st = [...g.stops].sort((a, b) => a.p - b.p).map((s) => `<stop offset="${s.p}%" stop-color="#${full(s.c)}"/>`).join("");
  if (g.type === "radial") return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><radialGradient id="g" cx="50%" cy="50%" r="50%">${st}</radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
  // Lineal (el cónico no existe en SVG: se aproxima con lineal)
  const a = ((g.angle - 90) * Math.PI) / 180;
  const x = Math.cos(a) * 50, y = Math.sin(a) * 50;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="${50 - x}%" y1="${50 - y}%" x2="${50 + x}%" y2="${50 + y}%">${st}</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
}

// Pinta el degradado en un canvas (igual que el CSS) para descargarlo como PNG
function toPng(g, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const st = [...g.stops].sort((a, b) => a.p - b.p);
  let grad;
  if (g.type === "radial") grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  else if (g.type === "conic") grad = ctx.createConicGradient(((g.angle - 90) * Math.PI) / 180, w / 2, h / 2);
  else {
    // Misma longitud de línea que usa CSS para el ángulo
    const a = (g.angle * Math.PI) / 180;
    const len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
    const dx = (Math.sin(a) * len) / 2, dy = (-Math.cos(a) * len) / 2;
    grad = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  }
  st.forEach((s) => grad.addColorStop(clamp(s.p / 100, 0, 1), `#${full(s.c)}`));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return new Promise((r) => canvas.toBlob(r, "image/png"));
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const SIZES = [
  ["1920×1080", 1920, 1080],
  ["2560×1440", 2560, 1440],
  ["1080×1920", 1080, 1920],
  ["1200×630", 1200, 630],
];

// Vista ampliada: el degradado aplicado a piezas reales y más exportaciones
function GradientShowcase({ g, css, copy, textTheme, theme }) {
  const [size, setSize] = useState(0);
  const native = tailwindNative(g);
  const first = full([...g.stops].sort((a, b) => a.p - b.p)[0].c);
  const chip = { color: textTheme, outline: `1px solid ${textTheme}40` };
  const savePng = async () => {
    const [label, w, h] = SIZES[size];
    const blob = await toPng(g, w, h);
    if (blob) downloadBlob(blob, `degradado_${label.replace("×", "x")}.png`);
  };
  return (
    <div style={{ "--theme": textTheme }} className={`flex min-h-0 flex-col gap-3 overflow-y-auto border-l border-white/10 pl-3 ${styles.scrollContainer}`}>
      <h3 className="ft-title text-sm font-bold uppercase">Aplicado</h3>
      <div className="overflow-hidden rounded-[6px] border border-white/10 bg-[#0b0b0f] text-white">
        <div className="flex h-28 flex-col justify-end p-3" style={{ background: css }}>
          <span className="text-lg font-black drop-shadow">Lanza tu proyecto</span>
          <span className="text-[11px] opacity-90 drop-shadow">Cabecera con el degradado de fondo</span>
        </div>
        <div className="flex flex-col gap-2 p-3">
          <span className="text-2xl font-black" style={{ backgroundImage: css, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
            Texto degradado
          </span>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-[6px] px-3 py-1.5 text-xs font-bold" style={{ background: css }}>
              Botón
            </span>
            <span className="rounded-[6px] p-[2px]" style={{ background: css }}>
              <span className="block rounded-[4px] bg-[#0b0b0f] px-3 py-1 text-xs font-bold">Borde degradado</span>
            </span>
            <span className="h-8 w-8 rounded-full" style={{ background: css }} aria-hidden />
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-2/3 rounded-full" style={{ background: css }} />
          </div>
        </div>
      </div>

      <h3 className="ft-title text-sm font-bold uppercase">Exportar</h3>
      {[
        ["CSS", `background: ${css};`],
        ["CSS con respaldo", `background: #${first};\nbackground: ${css};`],
        ...(native ? [["Tailwind (clases)", native]] : []),
        ["Tailwind (arbitrario)", `bg-[${css.replace(/\s+/g, "_")}]`],
      ].map(([label, code]) => (
        <div key={label} className="flex flex-col gap-1">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest opacity-70">
            <span>{label}</span>
            <button type="button" onClick={() => copy(code, label)} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-bold hover:bg-white/10" style={chip}>
              <IconCopy size={12} /> Copiar
            </button>
          </div>
          <code className="block whitespace-pre-wrap break-all rounded-[4px] bg-black/50 p-2 font-mono text-[11px] text-ft-ink/80">{code}</code>
        </div>
      ))}
      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-widest opacity-70">Imagen (fondo de pantalla, portada…)</span>
        <div className="flex flex-wrap gap-1">
          {SIZES.map(([label], i) => (
            <button key={label} type="button" onClick={() => setSize(i)} aria-pressed={size === i} style={size === i ? { backgroundColor: textTheme, color: theme } : chip} className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold">
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={savePng} style={{ backgroundColor: textTheme, color: theme }} className="flex flex-1 items-center justify-center gap-1 rounded-[4px] py-2 font-mono text-[11px] font-bold">
            <IconDownload size={14} /> PNG
          </button>
          <button
            type="button"
            onClick={() => downloadBlob(new Blob([toSvg(g, SIZES[size][1], SIZES[size][2])], { type: "image/svg+xml" }), "degradado.svg")}
            style={chip}
            title={g.type === "conic" ? "SVG no admite degradados cónicos: se exporta como lineal" : undefined}
            className="flex flex-1 items-center justify-center gap-1 rounded-[4px] py-2 font-mono text-[11px] font-bold"
          >
            <IconDownload size={14} /> SVG
          </button>
        </div>
      </div>
    </div>
  );
}

export default function GradientMaker({ theme, textTheme, colors = [], gradients = [], setGradients, expanded: expandedProp = false, onToggleExpand }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [g, setG] = useState(() => withIds(PRESETS[0]));
  const [selected, setSelected] = useState(g.stops[0].id);
  const palette = useMemo(() => colors.filter((c) => c?.color && isHex(c.color)), [colors]);
  const saved = Array.isArray(gradients) ? gradients : [];
  const css = toCss(g);
  const sel = g.stops.find((s) => s.id === selected) ?? g.stops[0];
  const sorted = [...g.stops].sort((a, b) => a.p - b.p);

  const update = (patch) => setG((x) => ({ ...x, ...patch }));
  const setStop = (id, patch) => setG((x) => ({ ...x, stops: x.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  const addStop = (c) => {
    if (g.stops.length >= MAX_STOPS) return toast.error(`Máximo ${MAX_STOPS} colores por degradado`);
    // Nuevo punto en el hueco más grande
    let best = { gap: -1, at: 50 };
    for (let i = 0; i < sorted.length - 1; i++) {
      const gap = sorted[i + 1].p - sorted[i].p;
      if (gap > best.gap) best = { gap, at: (sorted[i].p + sorted[i + 1].p) / 2 };
    }
    const stop = { id: uid(), c: full(c || sel?.c || "ffffff"), p: Math.round(best.at) };
    setG((x) => ({ ...x, stops: [...x.stops, stop] }));
    setSelected(stop.id);
  };
  const removeStop = (id) => {
    if (g.stops.length <= 2) return toast.error("Un degradado necesita al menos 2 colores");
    const rest = g.stops.filter((s) => s.id !== id);
    setG((x) => ({ ...x, stops: rest }));
    setSelected(rest[0].id);
  };
  // Clic en un color guardado: lo aplica al punto seleccionado
  const applyPalette = (hex) => sel && setStop(sel.id, { c: full(hex) });

  const reverse = () => setG((x) => ({ ...x, stops: x.stops.map((s) => ({ ...s, p: 100 - s.p })) }));
  const randomize = () => {
    const n = 2 + Math.floor(Math.random() * 2);
    const source = palette.length >= 2 && Math.random() < 0.6 ? palette.map((c) => full(c.color)) : null;
    const pick = () => (source ? source[Math.floor(Math.random() * source.length)] : randomHex());
    const next = withIds({
      type: g.type,
      angle: Math.floor(Math.random() * 36) * 10,
      stops: Array.from({ length: n }, (_, i) => [pick(), Math.round((i / (n - 1)) * 100)]),
    });
    setG(next);
    setSelected(next.stops[0].id);
  };
  const load = (raw) => {
    const next = withIds(raw);
    setG(next);
    setSelected(next.stops[0].id);
  };

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado`);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const save = () => {
    if (!setGradients) return;
    const item = toSaved(g);
    if (saved.some((x) => toCss(withIds(x)) === css)) return toast("Ese degradado ya está guardado", { icon: "ℹ️" });
    if (saved.length >= MAX_SAVED) return toast.error(`Máximo ${MAX_SAVED} degradados guardados`);
    setGradients([item, ...saved]);
    toast.success("Degradado guardado");
  };
  const removeSaved = (i) => setGradients?.(saved.filter((_, j) => j !== i));

  // Arrastrar en la barra: mueve el punto seleccionado
  const onBarPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = (ev) => clamp(Math.round(((ev.clientX - rect.left) / rect.width) * 100), 0, 100);
    const target = e.target.closest("[data-stop]")?.dataset.stop;
    let id = target;
    if (!id) {
      // Clic en la barra vacía: agrega un punto ahí con el color interpolado más cercano
      if (g.stops.length >= MAX_STOPS) return;
      const p = at(e);
      const near = sorted.reduce((a, b) => (Math.abs(b.p - p) < Math.abs(a.p - p) ? b : a));
      const stop = { id: uid(), c: near.c, p };
      setG((x) => ({ ...x, stops: [...x.stops, stop] }));
      id = stop.id;
    }
    setSelected(id);
    const move = (ev) => setStop(id, { p: at(ev) });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const field = { color: textTheme, border: `1px solid ${textTheme}40` };
  const seg = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme });
  const tailwind = `bg-[${css.replace(/\s+/g, "_")}]`;

  return (
    <div style={{ border: `2px solid ${theme}`, color: textTheme }} className="flex h-full w-full flex-col overflow-hidden rounded-xl">
      <div style={{ backgroundColor: theme }} className="relative flex h-14 shrink-0 items-center justify-center px-2">
        <div className="ft-title text-xl font-bold uppercase">Degradados</div>
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar: vista aplicada y más formatos de exportación"}
            className="absolute right-2 hidden rounded p-2 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>

      <div style={{ "--theme": textTheme }} className={`flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 md:flex-row ${expanded ? "md:overflow-hidden" : ""} ${styles.scrollContainer}`}>
        {/* Vista previa */}
        <div className="flex shrink-0 flex-col gap-2 md:min-h-0 md:flex-1 md:shrink">
          <div
            className="relative h-36 rounded-[6px] transition-[background] duration-300 md:h-auto md:min-h-[120px] md:flex-1"
            style={{ background: css, boxShadow: `inset 0 0 0 1px ${textTheme}25` }}
            aria-label="Vista previa del degradado"
            role="img"
          />
          {/* Barra de puntos */}
          <div
            onPointerDown={onBarPointer}
            className="relative mx-2 h-7 shrink-0 cursor-copy touch-none rounded-[4px]"
            style={{ background: `linear-gradient(90deg, ${sorted.map((s) => `#${full(s.c)} ${s.p}%`).join(", ")})`, boxShadow: `inset 0 0 0 1px ${textTheme}30` }}
            title="Clic para agregar un color · arrastra un punto para moverlo"
          >
            {g.stops.map((s) => (
              <span
                key={s.id}
                data-stop={s.id}
                role="slider"
                aria-label={`Posición de #${full(s.c)}`}
                aria-valuenow={s.p}
                aria-valuemin={0}
                aria-valuemax={100}
                tabIndex={0}
                onKeyDown={(e) => {
                  const d = e.shiftKey ? 10 : 1;
                  if (e.key === "ArrowLeft") setStop(s.id, { p: clamp(s.p - d, 0, 100) });
                  if (e.key === "ArrowRight") setStop(s.id, { p: clamp(s.p + d, 0, 100) });
                  if (e.key === "Delete" || e.key === "Backspace") removeStop(s.id);
                }}
                onFocus={() => setSelected(s.id)}
                className="absolute top-1/2 h-9 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-[3px] transition-transform active:cursor-grabbing"
                style={{
                  left: `${s.p}%`,
                  backgroundColor: `#${full(s.c)}`,
                  boxShadow: s.id === sel?.id ? `0 0 0 2px #000, 0 0 0 4px ${textTheme}` : "0 0 0 2px #000, 0 0 0 3px #ffffff80",
                  transform: `translate(-50%, -50%) scale(${s.id === sel?.id ? 1.1 : 1})`,
                }}
              />
            ))}
          </div>

          <div className="flex shrink-0 flex-col gap-1">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest opacity-60">
              <span>CSS</span>
              <span className="flex gap-1">
                <button type="button" onClick={() => copy(`background: ${css};`, "CSS")} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-bold opacity-100 hover:bg-white/10" style={{ outline: `1px solid ${textTheme}40` }}>
                  <IconCopy size={12} /> CSS
                </button>
                <button type="button" onClick={() => copy(tailwind, "Clase de Tailwind")} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-bold hover:bg-white/10" style={{ outline: `1px solid ${textTheme}40` }}>
                  <IconCopy size={12} /> Tailwind
                </button>
              </span>
            </div>
            <code className="block break-all rounded-[4px] bg-black/50 p-2 font-mono text-[11px] leading-relaxed text-ft-ink/80">
              background: {css};
            </code>
          </div>
        </div>

        {/* Controles */}
        <div className={`flex shrink-0 flex-col gap-3 md:min-h-0 md:overflow-y-auto ${expanded ? "md:w-[340px]" : "md:w-[46%]"}`}>
          <div className="flex items-center gap-2">
            <div role="radiogroup" aria-label="Tipo de degradado" className="flex flex-1 rounded-[3px] p-0.5" style={{ outline: `1px solid ${textTheme}40` }}>
              {TYPES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={g.type === t.id} onClick={() => update({ type: t.id })} style={seg(g.type === t.id)} className="flex-1 rounded-[2px] px-2 py-1 font-mono text-xs font-bold">
                  {t.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={reverse} aria-label="Invertir colores" title="Invertir" className="rounded-[3px] p-1.5 hover:bg-white/10">
              <IconArrowsExchange size={18} />
            </button>
            <button type="button" onClick={randomize} aria-label="Degradado aleatorio" title="Aleatorio (usa tus colores a veces)" className="rounded-[3px] p-1.5 hover:bg-white/10">
              <IconDice5 size={18} />
            </button>
          </div>

          {g.type !== "radial" && (
            <label className="flex items-center gap-2 font-mono text-xs">
              <span className="w-14 shrink-0 text-[10px] uppercase tracking-widest opacity-60">Ángulo</span>
              <input type="range" min={0} max={360} value={g.angle} onChange={(e) => update({ angle: Number(e.target.value) })} className="flex-1" style={{ accentColor: textTheme }} aria-label="Ángulo" />
              <span className="w-10 text-right tabular-nums">{g.angle}°</span>
            </label>
          )}

          {/* Puntos de color */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest opacity-60">
              <span>Colores · {g.stops.length}</span>
              <button type="button" onClick={() => addStop()} disabled={g.stops.length >= MAX_STOPS} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-bold opacity-100 hover:bg-white/10 disabled:opacity-30">
                <IconPlus size={12} /> Agregar
              </button>
            </div>
            {sorted.map((s) => (
              <div
                key={s.id}
                onClick={() => setSelected(s.id)}
                className="flex items-center gap-1.5 rounded-[3px] px-1 py-0.5"
                style={s.id === sel?.id ? { backgroundColor: `${textTheme}14`, outline: `1px solid ${textTheme}50` } : undefined}
              >
                <input type="color" value={`#${full(s.c)}`} onChange={(e) => setStop(s.id, { c: full(e.target.value) })} aria-label="Elegir color" className="h-6 w-7 shrink-0 cursor-pointer" />
                <input
                  defaultValue={`#${full(s.c).toUpperCase()}`}
                  key={s.c}
                  onBlur={(e) => (isHex(e.target.value) ? setStop(s.id, { c: full(e.target.value) }) : (e.target.value = `#${full(s.c).toUpperCase()}`))}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  aria-label="Color hex"
                  maxLength={7}
                  style={field}
                  className="h-6 w-[76px] shrink-0 rounded-[3px] bg-black px-1 font-mono text-[11px] uppercase"
                />
                <input type="range" min={0} max={100} value={s.p} onChange={(e) => setStop(s.id, { p: Number(e.target.value) })} aria-label="Posición" className="min-w-0 flex-1" style={{ accentColor: textTheme }} />
                <span className="w-8 shrink-0 text-right font-mono text-[11px] tabular-nums">{s.p}%</span>
                <button type="button" onClick={(e) => (e.stopPropagation(), removeStop(s.id))} aria-label={`Quitar #${full(s.c)}`} className="rounded-[3px] p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100">
                  <IconX size={14} />
                </button>
              </div>
            ))}
          </div>

          {/* Tus colores guardados */}
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-widest opacity-60">
              Tus colores{palette.length ? " · clic: aplicar · doble clic: agregar" : ""}
            </span>
            {palette.length ? (
              <div className="flex flex-wrap gap-1">
                {palette.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => applyPalette(c.color)}
                    onDoubleClick={() => addStop(c.color)}
                    title={`${c.nombre || ""} #${full(c.color).toUpperCase()}`}
                    aria-label={`Usar ${c.nombre || `#${full(c.color)}`}`}
                    className="h-6 w-6 rounded-[4px] transition-transform hover:scale-110 active:scale-95"
                    style={{ backgroundColor: `#${full(c.color)}`, boxShadow: "inset 0 0 0 1px #ffffff30" }}
                  />
                ))}
              </div>
            ) : (
              <span className="font-mono text-[11px] opacity-40">Guarda colores en la herramienta Colores para usarlos aquí.</span>
            )}
          </div>

          {/* Guardados y ejemplos */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest opacity-60">
              <span>{saved.length ? `Guardados · ${saved.length}` : "Ejemplos"}</span>
              {setGradients && (
                <button type="button" onClick={save} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-bold opacity-100 hover:bg-white/10" style={{ outline: `1px solid ${textTheme}40` }}>
                  <IconDeviceFloppy size={12} /> Guardar
                </button>
              )}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5">
              {(saved.length ? saved : PRESETS).map((item, i) => (
                <div key={i} className="group relative">
                  <button
                    type="button"
                    onClick={() => load(item)}
                    aria-label="Cargar degradado"
                    className="ft-rise block h-10 w-full rounded-[4px] transition-transform hover:-translate-y-0.5"
                    style={{ background: toCss(withIds(item)), boxShadow: "inset 0 0 0 1px #ffffff25", animationDelay: `${Math.min(i, 10) * 30}ms` }}
                  />
                  {saved.length > 0 && (
                    <button
                      type="button"
                      onClick={() => removeSaved(i)}
                      aria-label="Eliminar degradado guardado"
                      className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-black text-white group-hover:flex"
                    >
                      <IconTrash size={10} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {saved.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="w-full font-mono text-[10px] uppercase tracking-widest opacity-60">Ejemplos</span>
                {PRESETS.map((item, i) => (
                  <button key={i} type="button" onClick={() => load(item)} aria-label="Cargar ejemplo" className="h-5 w-10 rounded-[3px]" style={{ background: toCss(withIds(item)) }} />
                ))}
              </div>
            )}
          </div>
        </div>
        {expanded && <div className="hidden min-h-0 md:flex md:w-[360px] md:shrink-0 md:flex-col"><GradientShowcase g={g} css={css} copy={copy} textTheme={textTheme} theme={theme} /></div>}
      </div>
    </div>
  );
}
