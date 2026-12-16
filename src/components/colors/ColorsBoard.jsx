"use client";
import { forwardRef, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, rectSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import toast from "react-hot-toast";
import {
  IconArrowsMove,
  IconClipboard,
  IconDeviceFloppy,
  IconEraser,
  IconEye,
  IconEyeClosed,
  IconFileExport,
  IconPalette,
  IconPencil,
  IconPhotoSearch,
  IconPlus,
  IconTypography,
} from "@tabler/icons-react";
import PaletteExtractor from "./PaletteExtractor";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useHorizontalWheel } from "@/hooks/useHorizontalWheel";
import styles from "../style.module.css";

/* ---------- utilidades de color (los datos guardan el hex sin "#") ---------- */
const clean = (c) => String(c || "").trim().replace(/^#+/, "").toLowerCase();
const isHex = (c) => /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean(c));
const full = (c) => {
  const v = clean(c);
  return v.length === 3 ? v.split("").map((x) => x + x).join("") : v;
};
const toRgb = (c) => {
  const n = parseInt(full(c), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHsl = (c) => {
  let [r, g, b] = toRgb(c).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
};
const fromHsl = (h, s, l) => {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
};
const luminance = (c) => {
  const ch = toRgb(c).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const readable = (c) => (luminance(c) > 0.4 ? "#111111" : "#ffffff");

const FORMATS = {
  HEX: (c) => `#${full(c).toUpperCase()}`,
  RGB: (c) => `rgb(${toRgb(c).join(", ")})`,
  HSL: (c) => {
    const [h, s, l] = toHsl(c);
    return `hsl(${h}, ${s}%, ${l}%)`;
  },
};

// Formatos que se muestran (y copian) en el panel inferior
const ALL_FORMATS = {
  ...FORMATS,
  HSB: (c) => {
    const [r, g, b] = toRgb(c).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return `hsb(${Math.round((h * 60 + 360) % 360)}, ${Math.round(max ? (d / max) * 100 : 0)}%, ${Math.round(max * 100)}%)`;
  },
  CMYK: (c) => {
    const [r, g, b] = toRgb(c).map((v) => v / 255);
    const k = 1 - Math.max(r, g, b);
    const f = (v) => (k === 1 ? 0 : Math.round(((1 - v - k) / (1 - k)) * 100));
    return `cmyk(${f(r)}%, ${f(g)}%, ${f(b)}%, ${Math.round(k * 100)}%)`;
  },
  CSS: (c) => `--color: #${full(c).toUpperCase()};`,
};

const harmonies = (c) => {
  if (!isHex(c)) return [];
  const [h, s, l] = toHsl(c);
  const rot = (d) => fromHsl((h + d + 360) % 360, s, l);
  return [
    { label: "Complementario", colors: [rot(180)] },
    { label: "Análogos", colors: [rot(-30), rot(30)] },
    { label: "Tríada", colors: [rot(120), rot(240)] },
    { label: "Tonos", colors: [fromHsl(h, s, Math.min(l + 20, 95)), fromHsl(h, s, Math.min(l + 10, 95)), fromHsl(h, s, Math.max(l - 10, 5)), fromHsl(h, s, Math.max(l - 20, 5))] },
  ];
};

const isFilled = (c) => !!(c?.color && isHex(c.color));
const slug = (s, i) => (s || `color-${i + 1}`).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `color-${i + 1}`;

/* ---------- piezas ---------- */
function Swatch(props) {
  const { color, showNames } = props;
  // En la vista de solo muestras, el nombre aparece en un tooltip al pasar el ratón
  if (showNames || !isFilled(color)) return <SwatchBody {...props} />;
  const hex = `#${full(color.color)}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <SwatchBody {...props} />
      </TooltipTrigger>
      <TooltipContent side="top" className="text-center">
        <div className="font-semibold normal-case tracking-normal">{color.nombre || hex}</div>
        <div className="text-[10px] uppercase opacity-60">{hex}</div>
      </TooltipContent>
    </Tooltip>
  );
}

const SwatchBody = forwardRef(function SwatchBody({ color, showNames, arrange, index, textTheme, ...rest }, ref) {
  const filled = isFilled(color);
  const hex = filled ? `#${full(color.color)}` : null;
  return (
    <motion.div
      ref={ref}
      {...rest}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2, delay: Math.min(index, 24) * 0.012 }}
      title={showNames && filled ? `${color.nombre || hex} · ${hex}` : undefined}
      style={{ outline: arrange ? `1px dashed ${textTheme}80` : undefined, "--sw": hex || "transparent" }}
      className={[
        "group relative flex items-center gap-2 rounded-[8px] select-none",
        showNames ? "h-12 w-[180px] md:w-[194px] p-1.5 pr-2" : "h-12 w-12 p-1",
        filled ? "bg-black/80 cursor-pointer transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_22px_-8px_var(--sw)]" : arrange ? "cursor-pointer" : "",
      ].join(" ")}
    >
      {filled ? (
        <>
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-white/15 text-[10px] font-bold opacity-100 transition-transform duration-200 group-hover:scale-105"
            style={{ backgroundColor: hex, color: readable(color.color) }}
          >
            <span className="opacity-0 group-hover:opacity-100 transition-opacity">Aa</span>
          </span>
          {showNames && (
            <span className="min-w-0 leading-tight" style={{ color: textTheme }}>
              <span className="block truncate text-sm font-semibold">{color.nombre || hex}</span>
              <span className="block font-mono text-[10px] uppercase opacity-60">{hex}</span>
            </span>
          )}
        </>
      ) : (
        arrange && <IconPlus size={14} className="mx-auto opacity-30" style={{ color: textTheme }} />
      )}
    </motion.div>
  );
});

function SortableSwatch({ color, onOpen, ...rest }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: String(color.id) });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      className="touch-none"
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <Swatch color={color} arrange {...rest} />
    </div>
  );
}

/* ---------- Contraste WCAG entre dos colores + escala de tonos ---------- */
function ColorSlot({ label, value, onChange, options, textTheme, active, onFocus }) {
  return (
    <label
      onFocus={onFocus}
      onClick={onFocus}
      className="flex min-w-0 items-center gap-1.5 rounded-[3px] transition-colors"
      style={active ? { boxShadow: `-3px 0 0 ${textTheme}` } : undefined}
    >
      <span className="w-11 shrink-0 text-[10px] uppercase tracking-widest opacity-60">{label}</span>
      <input
        type="color"
        value={`#${full(value)}`}
        onChange={(e) => onChange(clean(e.target.value))}
        aria-label={`Color de ${label.toLowerCase()}`}
        className="h-7 w-7 shrink-0 cursor-pointer"
      />
      <select
        value=""
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label={`Elegir ${label.toLowerCase()} de la paleta`}
        style={{ color: textTheme, border: `1px solid ${textTheme}40` }}
        className="h-7 min-w-0 flex-1 rounded-[3px] bg-black px-1 text-[11px]"
      >
        <option value="">#{full(value).toUpperCase()}</option>
        {options.map(({ c }) => (
          <option key={c.id} value={full(c.color)}>
            {c.nombre || `#${full(c.color)}`}
          </option>
        ))}
      </select>
    </label>
  );
}

function ContrastPanel({ filled, textTheme, onCopy }) {
  const [fg, setFg] = useState(() => full(filled[1]?.c.color || "ffffff"));
  const [bg, setBg] = useState(() => full(filled[0]?.c.color || "000000"));
  const [active, setActive] = useState("fg");
  const selected = active === "fg" ? fg : bg;
  const ratio = contrast(fg, bg);
  const checks = [
    ["AA", 4.5, "Texto normal AA (4.5:1)"],
    ["AAA", 7, "Texto normal AAA (7:1)"],
    ["AA+", 3, "Texto grande o iconos AA (3:1)"],
  ];
  const [h, sat] = toHsl(selected);
  const shades = [95, 85, 72, 60, 50, 40, 30, 20, 10].map((l) => fromHsl(h, sat, l));
  return (
    <div className="shrink-0 border-t px-3 py-2 font-mono text-xs" style={{ borderColor: `${textTheme}30`, color: textTheme }}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <div className="flex min-w-0 flex-col gap-1">
          <ColorSlot label="Texto" value={fg} onChange={(v) => (setFg(v), setActive("fg"))} options={filled} textTheme={textTheme} active={active === "fg"} onFocus={() => setActive("fg")} />
          <ColorSlot label="Fondo" value={bg} onChange={(v) => (setBg(v), setActive("bg"))} options={filled} textTheme={textTheme} active={active === "bg"} onFocus={() => setActive("bg")} />
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex h-[60px] w-28 flex-col items-center justify-center rounded-[4px] transition-colors duration-300"
            style={{ backgroundColor: `#${bg}`, color: `#${fg}`, border: `1px solid ${textTheme}30` }}
            aria-hidden
          >
            <span className="text-xl font-bold leading-none">Aa</span>
            <span className="text-[10px]">texto</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-bold tabular-nums" aria-label={`Contraste ${ratio.toFixed(2)} a 1`}>
              {ratio.toFixed(2)}:1
            </span>
            <div className="flex gap-1">
              {checks.map(([tag, min, help]) => (
                <span
                  key={tag}
                  title={help}
                  className="rounded-[3px] px-1 text-[10px] font-bold"
                  style={ratio >= min ? { backgroundColor: textTheme, color: "black" } : { border: `1px solid ${textTheme}40`, opacity: 0.6 }}
                >
                  {ratio >= min ? "✓" : "✗"} {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <span className="w-11 shrink-0 text-[10px] uppercase tracking-widest opacity-60">Tonos</span>
        <div className="flex h-6 flex-1 overflow-hidden rounded-[3px]">
          {shades.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onCopy(`#${c.toUpperCase()}`)}
              title={`Copiar #${c.toUpperCase()}`}
              aria-label={`Copiar tono #${c.toUpperCase()}`}
              style={{ backgroundColor: `#${c}` }}
              className="flex-1 origin-bottom transition-transform duration-150 hover:scale-y-125"
            />
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-start gap-1.5">
        <span className="w-11 shrink-0 pt-1 text-[10px] uppercase tracking-widest opacity-60" title={`Formatos del color de ${active === "fg" ? "texto" : "fondo"}`}>
          {active === "fg" ? "Texto" : "Fondo"}
        </span>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 sm:grid-cols-3">
          {Object.entries(ALL_FORMATS).map(([name, fn]) => {
            const value = fn(selected);
            return (
              <button
                key={name}
                type="button"
                onClick={() => onCopy(value, `#${full(selected)}`)}
                title={`Copiar ${value}`}
                aria-label={`Copiar ${name} ${value}`}
                style={{ border: `1px solid ${textTheme}25` }}
                className="flex min-w-0 items-center gap-1.5 rounded-[3px] px-1.5 py-1 text-left transition-colors hover:bg-white/10"
              >
                <span className="shrink-0 text-[9px] font-bold opacity-50">{name}</span>
                <span className="truncate text-[11px]">{value}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function ColorsBoard({ colors = [], setColors, moveColor, theme, textTheme, setTheme, setTextTheme, displayColors, setDisplayColors }) {
  const scrollRef = useRef(null);
  const [arrange, setArrange] = useState(false);
  const [format, setFormat] = useState("HEX");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ nombre: "", color: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [extractOpen, setExtractOpen] = useState(false);
  const showNames = !!displayColors;

  useHorizontalWheel(scrollRef);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } })
  );

  const filled = colors.map((c, i) => ({ c, i })).filter(({ c }) => isFilled(c));
  const lastFilled = colors.map(isFilled).lastIndexOf(true);
  const current = editing !== null ? colors[editing] : null;
  const draftOk = isHex(draft.color);

  const copy = async (text, swatch) => {
    try {
      await navigator.clipboard.writeText(text);
      toast((t) => (
        <span className="flex items-center gap-3">
          <span className="h-4 w-4 rounded-[3px] border border-white/30" style={{ backgroundColor: swatch }} />
          Copiado <b className="font-mono">{text}</b>
        </span>
      ));
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const edit = (index) => {
    const c = colors[index];
    setDraft({ nombre: c?.nombre || "", color: c?.color ? `#${full(c.color)}` : "#b91c1c" });
    setEditing(index);
  };

  const newColor = () => {
    const index = colors.findIndex((c) => !isFilled(c));
    if (index === -1) return toast.error(`Los ${colors.length} espacios de colores están ocupados`);
    edit(index);
  };

  const save = () => {
    if (!draftOk) return toast.error("Escribe un color hex válido");
    setColors(editing, draft.nombre.trim() || `#${full(draft.color).toUpperCase()}`, full(draft.color));
    toast.success("Color guardado");
    setEditing(null);
  };

  const remove = () => {
    setColors(editing, "", "");
    setConfirmDelete(false);
    setEditing(null);
    toast("Color eliminado", { icon: "🗑️" });
  };

  const pasteColor = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      const m = text.match(/#?([0-9a-f]{6}|[0-9a-f]{3})\b/i);
      if (m) setDraft((d) => ({ ...d, color: `#${full(m[1])}` }));
      else toast.error("No hay un color hex en el portapapeles");
    } catch {
      toast.error("Portapapeles no disponible");
    }
  };

  const exports = useMemo(() => {
    const list = filled.map(({ c, i }) => ({ name: slug(c.nombre, i), hex: `#${full(c.color)}` }));
    return {
      CSS: `:root {\n${list.map((x) => `  --${x.name}: ${x.hex};`).join("\n")}\n}`,
      Tailwind: `colors: {\n${list.map((x) => `  "${x.name}": "${x.hex}",`).join("\n")}\n}`,
      JSON: JSON.stringify(Object.fromEntries(list.map((x) => [x.name, x.hex])), null, 2),
    };
  }, [filled]);

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id || !moveColor) return;
    const from = colors.findIndex((c) => String(c.id) === String(active.id));
    const to = colors.findIndex((c) => String(c.id) === String(over.id));
    if (from !== -1 && to !== -1) moveColor(from, to);
  };

  const headerBtn = "flex h-10 w-10 items-center justify-center rounded-[4px] transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-90";
  const gridClass = "grid h-full grid-flow-col auto-cols-max grid-rows-[repeat(auto-fill,3rem)] content-start gap-2 p-3 md:p-4";
  const field = { color: textTheme, border: `1px solid ${textTheme}60` };
  const vsBlack = draftOk ? contrast(draft.color, "000000") : 0;
  const vsWhite = draftOk ? contrast(draft.color, "ffffff") : 0;

  return (
    <TooltipProvider delayDuration={120} skipDelayDuration={300}>
    <div style={{ border: `2px solid ${theme}` }} className="flex flex-col h-full w-full rounded-xl overflow-hidden">
      <div style={{ backgroundColor: theme, color: textTheme }} className="relative h-14 shrink-0 flex items-center px-2 gap-1">
        {setDisplayColors && (
          <button type="button" aria-label={showNames ? "Mostrar solo muestras" : "Mostrar nombres"} title={showNames ? "Solo muestras" : "Mostrar nombres"} onClick={() => setDisplayColors()} className={headerBtn}>
            {showNames ? <IconEye size={22} /> : <IconEyeClosed size={22} />}
          </button>
        )}
        <button
          type="button"
          aria-label={`Formato al copiar: ${format}`}
          title="Formato que se copia al hacer clic en un color"
          onClick={() => setFormat((f) => (f === "HEX" ? "RGB" : f === "RGB" ? "HSL" : "HEX"))}
          className="h-8 rounded-[3px] px-2 font-mono text-[11px] font-bold hover:bg-white/10"
          style={{ outline: `1px solid ${textTheme}50` }}
        >
          {format}
        </button>
        <div className="flex-1 flex flex-col items-center leading-none">
          <div className="ft-title text-xl font-bold uppercase">Colores</div>
          <div className="mt-0.5 font-mono text-[10px] opacity-60">
            {filled.length}/{colors.length}
          </div>
        </div>
        <button type="button" aria-label="Extraer paleta de una imagen" title="Extraer paleta de una imagen" onClick={() => setExtractOpen(true)} className={headerBtn}>
          <IconPhotoSearch size={22} />
        </button>
        <button type="button" aria-label="Exportar paleta" title="Exportar paleta" onClick={() => setExportOpen(true)} disabled={!filled.length} className={`${headerBtn} disabled:opacity-30`}>
          <IconFileExport size={22} />
        </button>
        <button type="button" aria-label="Nuevo color" title="Nuevo color" onClick={newColor} className={headerBtn}>
          <IconPlus size={24} />
        </button>
        <button
          type="button"
          aria-label={arrange ? "Terminar de ordenar" : "Ordenar colores"}
          aria-pressed={arrange}
          title={arrange ? "Listo" : "Ordenar y editar"}
          onClick={() => setArrange((v) => !v)}
          className={headerBtn}
          style={arrange ? { backgroundColor: textTheme, color: theme } : undefined}
        >
          {arrange ? <IconArrowsMove size={22} /> : <IconPencil size={22} />}
        </button>
      </div>

      <div
        ref={scrollRef}
        style={{ "--theme": textTheme, backgroundColor: `${theme}90` }}
        className={`w-full flex-1 min-h-0 overflow-x-auto overflow-y-hidden ${styles.scrollContainer}`}
      >
        {arrange ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={colors.map((c) => String(c.id))} strategy={rectSortingStrategy}>
              <div className={gridClass}>
                {colors.map((c, index) => (
                  <SortableSwatch key={c.id} color={c} index={index} showNames={showNames} textTheme={textTheme} onOpen={() => edit(index)} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : lastFilled === -1 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 font-mono text-xs" style={{ color: textTheme }}>
            <span className="opacity-60">Aún no hay colores</span>
            <button type="button" onClick={newColor} style={{ backgroundColor: textTheme, color: theme }} className="rounded-[3px] px-3 py-1 font-bold">
              + Nuevo color
            </button>
          </div>
        ) : (
          <div className={gridClass}>
            {colors.slice(0, lastFilled + 1).map((c, index) => (
              <div key={c.id} onClick={() => isFilled(c) && copy(FORMATS[format](c.color), `#${full(c.color)}`)}>
                <Swatch color={c} index={index} showNames={showNames} textTheme={textTheme} />
              </div>
            ))}
          </div>
        )}
      </div>

      {!arrange && (
        <ContrastPanel
          key={filled.length ? "con-paleta" : "sin-paleta"}
          filled={filled}
          textTheme={textTheme}
          onCopy={(v, sw) => copy(v, sw ?? v)}
        />
      )}

      {/* Editor */}
      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent
          style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
          className="w-[95vw] max-w-lg max-h-[90dvh] overflow-y-auto gap-3"
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), save())}
        >
          <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
            {isFilled(current) ? "Editar color" : "Nuevo color"}
          </DialogTitle>
          <DialogDescription className="sr-only">Editor de colores</DialogDescription>

          <div
            className="relative flex h-24 items-end justify-between rounded-[8px] p-3 transition-colors duration-200"
            style={{ backgroundColor: draftOk ? `#${full(draft.color)}` : "#222", color: draftOk ? readable(draft.color) : "#fff" }}
          >
            <span className="text-lg font-bold">{draft.nombre || (draftOk ? `#${full(draft.color).toUpperCase()}` : "Inválido")}</span>
            {draftOk && (
              <span className="text-right font-mono text-[10px] leading-tight">
                {FORMATS.RGB(draft.color)}
                <br />
                {FORMATS.HSL(draft.color)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Elegir color"
              value={draftOk ? `#${full(draft.color)}` : "#000000"}
              onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))}
              className="h-10 w-12 shrink-0 cursor-pointer rounded border-0 bg-transparent"
            />
            <Input aria-label="Hex" value={draft.color} onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))} placeholder="#RRGGBB" maxLength={7} style={{ ...field, borderColor: draftOk ? `${textTheme}60` : "#ef4444" }} className="font-mono uppercase" />
            <Button type="button" variant="ghost" onClick={pasteColor} title="Pegar hex del portapapeles" style={{ color: textTheme, border: `1px solid ${textTheme}60` }}>
              <IconClipboard size={18} />
            </Button>
          </div>
          <Input aria-label="Nombre del color" value={draft.nombre} maxLength={40} onChange={(e) => setDraft((d) => ({ ...d, nombre: e.target.value }))} placeholder="Nombre (p. ej. primario)" style={field} />

          {draftOk && (
            <>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                {[
                  ["sobre negro", vsBlack],
                  ["sobre blanco", vsWhite],
                ].map(([label, ratio]) => (
                  <span key={label} className="rounded-[3px] border border-white/15 px-1.5 py-0.5">
                    {label} {ratio.toFixed(1)}:1{" "}
                    <b style={{ color: ratio >= 4.5 ? "#4ade80" : ratio >= 3 ? "#facc15" : "#f87171" }}>{ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA grande" : "falla"}</b>
                  </span>
                ))}
              </div>
              <div className="flex flex-col gap-1.5">
                {harmonies(draft.color).map((h) => (
                  <div key={h.label} className="flex items-center gap-2">
                    <span className="w-20 shrink-0 font-mono text-[10px] uppercase tracking-wider opacity-60">{h.label}</span>
                    {h.colors.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={`Usar #${c.toUpperCase()}`}
                        aria-label={`Usar #${c}`}
                        onClick={() => setDraft((d) => ({ ...d, color: `#${c}` }))}
                        className="h-6 w-8 rounded-[4px] border border-white/20 transition-transform hover:scale-110 active:scale-95"
                        style={{ backgroundColor: `#${c}` }}
                      />
                    ))}
                  </div>
                ))}
              </div>
              {(setTheme || setTextTheme) && (
                <div className="flex gap-2">
                  {setTheme && (
                    <Button type="button" variant="ghost" className="flex-1 text-xs font-bold" style={{ color: textTheme, border: `1px solid ${textTheme}50` }} onClick={() => { setTheme(full(draft.color)); toast.success("Tema de la app actualizado"); }}>
                      <IconPalette size={16} /> Usar como tema
                    </Button>
                  )}
                  {setTextTheme && (
                    <Button type="button" variant="ghost" className="flex-1 text-xs font-bold" style={{ color: textTheme, border: `1px solid ${textTheme}50` }} onClick={() => { setTextTheme(full(draft.color)); toast.success("Color de texto de la app actualizado"); }}>
                      <IconTypography size={16} /> Usar como texto
                    </Button>
                  )}
                </div>
              )}
            </>
          )}

          <div className="flex items-center gap-2 pt-1">
            {isFilled(current) && (
              <Button variant="destructive" className="h-10 font-bold" onClick={() => setConfirmDelete(true)} aria-label="Eliminar color">
                <IconEraser size={18} />
              </Button>
            )}
            <Button onClick={save} disabled={!draftOk} className="h-10 flex-1 font-bold" style={{ color: theme, backgroundColor: textTheme }}>
              <IconDeviceFloppy size={18} /> Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Exportar paleta */}
      <PaletteExtractor
        open={extractOpen}
        onOpenChange={setExtractOpen}
        colors={colors}
        setColors={setColors}
        theme={theme}
        textTheme={textTheme}
      />

      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="w-[95vw] max-w-lg max-h-[90dvh] overflow-y-auto gap-3">
          <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
            Exportar paleta
          </DialogTitle>
          <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
            {filled.length} colores
          </DialogDescription>
          <div className="flex h-8 overflow-hidden rounded-[6px]">
            {filled.map(({ c }) => (
              <span key={c.id} className="flex-1" style={{ backgroundColor: `#${full(c.color)}` }} title={c.nombre} />
            ))}
          </div>
          {Object.entries(exports).map(([label, code]) => (
            <div key={label} className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-widest opacity-60">{label}</span>
                <button type="button" onClick={() => copy(code, textTheme)} className="rounded-[3px] px-2 py-0.5 font-mono text-[11px] font-bold hover:bg-white/10">
                  COPIAR
                </button>
              </div>
              <pre style={{ "--theme": textTheme }} className={`max-h-32 overflow-auto rounded-[4px] bg-black/50 p-2 font-mono text-[11px] text-white/80 ${styles.scrollContainer}`}>
                {code}
              </pre>
            </div>
          ))}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{current?.nombre}”?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={{ color: theme, backgroundColor: textTheme }} className="font-bold">
              Cancelar
            </AlertDialogCancel>
            <Button variant="destructive" className="font-bold" onClick={remove}>
              Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </TooltipProvider>
  );
}
