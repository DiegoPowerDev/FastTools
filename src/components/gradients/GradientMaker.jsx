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

export default function GradientMaker({ theme, textTheme, colors = [], gradients = [], setGradients }) {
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
      <div style={{ backgroundColor: theme }} className="flex h-14 shrink-0 items-center justify-center px-2">
        <div className="ft-title text-xl font-bold uppercase">Degradados</div>
      </div>

      <div style={{ "--theme": textTheme }} className={`flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 md:flex-row ${styles.scrollContainer}`}>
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
            <code className="block break-all rounded-[4px] bg-black/50 p-2 font-mono text-[11px] leading-relaxed text-white/80">
              background: {css};
            </code>
          </div>
        </div>

        {/* Controles */}
        <div className="flex shrink-0 flex-col gap-3 md:w-[46%] md:min-h-0 md:overflow-y-auto">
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
      </div>
    </div>
  );
}
