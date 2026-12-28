"use client";
// Estudio de paletas (vista ampliada de Colores): armonías desde un color,
// contraste WCAG entre todos los colores de la paleta, vista previa en una
// interfaz de ejemplo y exportación a variables CSS o tema de Tailwind.
import { useMemo, useState } from "react";
import { IconCheck, IconCopy, IconDeviceFloppy, IconMoon, IconSun, IconX } from "@tabler/icons-react";
import styles from "../style.module.css";
import { full, toHsl, fromHsl, contrast, readable, isHex } from "./colorUtils";

const wrap = (h) => (h + 360) % 360;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Armonías de 2 a 5 colores (el primero es siempre la base)
function schemes(base) {
  const [h, s, l] = toHsl(base);
  const at = (d, ds = 0, dl = 0) => fromHsl(wrap(h + d), clamp(s + ds, 0, 100), clamp(l + dl, 4, 96));
  return [
    { id: "comp", label: "Complementario", colors: [base, at(180), at(0, -10, 25), at(180, -10, -20)] },
    { id: "split", label: "Complementario dividido", colors: [base, at(150), at(210)] },
    { id: "analog", label: "Análogos", colors: [at(-30), base, at(30), at(60)] },
    { id: "triad", label: "Tríada", colors: [base, at(120), at(240)] },
    { id: "tetrad", label: "Tétrada", colors: [base, at(90), at(180), at(270)] },
    { id: "mono", label: "Monocromático", colors: [at(0, 0, 30), at(0, 0, 15), base, at(0, 0, -15), at(0, 0, -30)] },
  ];
}

const RATING = (r) => (r >= 7 ? ["AAA", "#4ade80"] : r >= 4.5 ? ["AA", "#4ade80"] : r >= 3 ? ["AA grande", "#facc15"] : ["Falla", "#f87171"]);

// Asigna papeles a la paleta para la vista previa y la exportación
function roles(palette, dark) {
  const [primary, secondary = primary, accent = secondary] = palette;
  const [h, s] = toHsl(primary);
  const bg = dark ? fromHsl(h, Math.min(s, 25), 8) : fromHsl(h, Math.min(s, 30), 97);
  const surface = dark ? fromHsl(h, Math.min(s, 22), 14) : "ffffff";
  const text = dark ? fromHsl(h, 10, 92) : fromHsl(h, 25, 12);
  const muted = dark ? fromHsl(h, 8, 65) : fromHsl(h, 10, 40);
  return { primary, secondary, accent, background: bg, surface, text, muted, onPrimary: readable(primary).slice(1), onSecondary: readable(secondary).slice(1) };
}

const ROLE_LABEL = {
  primary: "Primario",
  secondary: "Secundario",
  accent: "Acento",
  background: "Fondo",
  surface: "Superficie",
  text: "Texto",
  muted: "Texto suave",
  onPrimary: "Texto sobre primario",
  onSecondary: "Texto sobre secundario",
};

export default function PaletteStudio({ base, saved, onCopy, onSaveColors, theme, textTheme }) {
  const [schemeId, setSchemeId] = useState("comp");
  const [removed, setRemoved] = useState([]);
  const [dark, setDark] = useState(true);
  const [exportFmt, setExportFmt] = useState("css");
  const ok = isHex(base);
  const list = useMemo(() => (ok ? schemes(full(base)) : []), [base, ok]);
  const scheme = list.find((x) => x.id === schemeId) ?? list[0];
  const palette = (scheme?.colors ?? []).filter((c) => !removed.includes(c));
  const r = palette.length ? roles(palette, dark) : null;

  const code = useMemo(() => {
    if (!r) return "";
    const kebab = (k) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    if (exportFmt === "css") {
      return `:root {\n${Object.entries(r).map(([k, v]) => `  --color-${kebab(k)}: #${v.toUpperCase()};`).join("\n")}\n}`;
    }
    // Tailwind: escala 50–900 del primario + papeles
    const [h, s] = toHsl(r.primary);
    const scale = { 50: 96, 100: 90, 200: 80, 300: 68, 400: 58, 500: 48, 600: 40, 700: 32, 800: 24, 900: 16 };
    const shades = Object.entries(scale).map(([k, l]) => `          ${k}: "#${fromHsl(h, s, l).toUpperCase()}",`).join("\n");
    const rest = Object.entries(r)
      .filter(([k]) => k !== "primary")
      .map(([k, v]) => `        ${JSON.stringify(kebab(k))}: "#${v.toUpperCase()}",`)
      .join("\n");
    return `// tailwind.config.js\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n        primary: {\n          DEFAULT: "#${r.primary.toUpperCase()}",\n${shades}\n        },\n${rest}\n      },\n    },\n  },\n};`;
  }, [r, exportFmt]);

  if (!ok) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center font-mono text-xs opacity-60" style={{ color: textTheme }}>
        Elige un color guardado a la izquierda para generar paletas a partir de él.
      </div>
    );
  }

  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  const savedHex = new Set(saved.map((x) => full(x)));
  const newOnes = palette.filter((c) => !savedHex.has(full(c)));

  return (
    <div style={{ "--theme": textTheme, color: textTheme }} className={`flex h-full min-h-0 flex-col gap-3 overflow-y-auto pr-1 ${styles.scrollContainer}`}>
      {/* Armonías */}
      <section className="flex flex-col gap-1.5">
        <h3 className="ft-title text-sm font-bold uppercase">Armonías de #{full(base).toUpperCase()}</h3>
        {list.map((sc) => (
          <button
            key={sc.id}
            type="button"
            onClick={() => (setSchemeId(sc.id), setRemoved([]))}
            aria-pressed={sc.id === scheme.id}
            style={sc.id === scheme.id ? { outline: `2px solid ${textTheme}` } : { outline: `1px solid ${textTheme}20` }}
            className="flex items-center gap-2 rounded-[4px] p-1.5 text-left transition-transform hover:-translate-y-0.5"
          >
            <span className="w-40 shrink-0 font-mono text-[10px] uppercase tracking-wider opacity-80">{sc.label}</span>
            <span className="flex h-6 flex-1 overflow-hidden rounded-[3px]">
              {sc.colors.map((c, i) => (
                <span key={i} className="flex-1" style={{ backgroundColor: `#${c}` }} />
              ))}
            </span>
          </button>
        ))}
      </section>

      {/* Paleta elegida */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <h3 className="ft-title text-sm font-bold uppercase">Paleta · {palette.length}</h3>
          {onSaveColors && (
            <button
              type="button"
              onClick={() => onSaveColors(newOnes)}
              disabled={!newOnes.length}
              title={newOnes.length ? "Guardar en espacios vacíos de tus colores" : "Todos ya están guardados"}
              style={chip(false)}
              className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold disabled:opacity-30"
            >
              <IconDeviceFloppy size={14} /> Guardar {newOnes.length || ""}
            </button>
          )}
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {palette.map((c) => (
            <div key={c} className="group relative">
              <button
                type="button"
                onClick={() => onCopy(`#${c.toUpperCase()}`, `#${c}`)}
                title={`Copiar #${c.toUpperCase()}`}
                className="flex h-16 w-full items-end rounded-[4px] p-1 font-mono text-[10px] font-bold transition-transform hover:-translate-y-0.5"
                style={{ backgroundColor: `#${c}`, color: readable(c) }}
              >
                #{c.toUpperCase()}
              </button>
              {palette.length > 2 && (
                <button
                  type="button"
                  onClick={() => setRemoved((x) => [...x, c])}
                  aria-label={`Quitar #${c} de la paleta`}
                  className="absolute right-0.5 top-0.5 rounded-[2px] bg-black/50 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                >
                  <IconX size={11} />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Contraste WCAG */}
      <section className="flex flex-col gap-1.5">
        <h3 className="ft-title text-sm font-bold uppercase">Contraste (WCAG)</h3>
        <p className="font-mono text-[10px] opacity-60">Texto (fila) sobre fondo (columna). AA pide 4.5:1 en texto normal y 3:1 en texto grande.</p>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 font-mono text-[10px]">
            <thead>
              <tr>
                <th />
                {palette.map((c) => (
                  <th key={c} className="h-4 rounded-[2px]" style={{ backgroundColor: `#${c}` }} title={`Fondo #${c}`} />
                ))}
              </tr>
            </thead>
            <tbody>
              {palette.map((fg) => (
                <tr key={fg}>
                  <th className="w-4 rounded-[2px]" style={{ backgroundColor: `#${fg}` }} title={`Texto #${fg}`} />
                  {palette.map((bg) => {
                    if (fg === bg) return <td key={bg} className="rounded-[2px] bg-white/5 text-center opacity-30">—</td>;
                    const ratio = contrast(fg, bg);
                    const [tag, color] = RATING(ratio);
                    return (
                      <td key={bg} className="rounded-[2px] p-1 text-center" style={{ backgroundColor: `#${bg}`, color: `#${fg}` }} title={`${ratio.toFixed(2)}:1 · ${tag}`}>
                        <div className="font-bold">{ratio.toFixed(1)}</div>
                        <div className="rounded-[2px] bg-black/60 px-0.5 text-[9px] font-bold" style={{ color }}>
                          {tag}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Vista previa */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <h3 className="ft-title text-sm font-bold uppercase">Vista previa</h3>
          <button type="button" onClick={() => setDark((v) => !v)} style={chip(false)} className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold" aria-label={dark ? "Ver en modo claro" : "Ver en modo oscuro"}>
            {dark ? <IconSun size={14} /> : <IconMoon size={14} />} {dark ? "Claro" : "Oscuro"}
          </button>
        </div>
        <UiPreview r={r} />
        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
          {[
            ["Texto / fondo", r.text, r.background],
            ["Botón primario", r.onPrimary, r.primary],
            ["Texto suave", r.muted, r.surface],
          ].map(([label, fg, bg]) => {
            const ratio = contrast(fg, bg);
            const [tag, color] = RATING(ratio);
            return (
              <span key={label} className="flex items-center gap-1 rounded-[3px] px-1.5 py-0.5" style={{ outline: `1px solid ${textTheme}25` }}>
                {label} {ratio.toFixed(1)}:1 <b style={{ color }}>{tag}</b>
              </span>
            );
          })}
        </div>
      </section>

      {/* Exportar */}
      <section className="flex flex-col gap-1.5 pb-1">
        <div className="flex items-center gap-1">
          <h3 className="ft-title mr-auto text-sm font-bold uppercase">Exportar</h3>
          {[
            ["css", "Variables CSS"],
            ["tailwind", "Tailwind"],
          ].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setExportFmt(id)} aria-pressed={exportFmt === id} style={chip(exportFmt === id)} className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold">
              {label}
            </button>
          ))}
          <button type="button" onClick={() => onCopy(code, `#${r.primary}`)} style={{ backgroundColor: textTheme, color: theme }} className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold" aria-label="Copiar el código">
            <IconCopy size={14} /> Copiar
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
          {Object.entries(r).map(([k, v]) => (
            <span key={k} className="flex items-center gap-1 truncate" title={`${ROLE_LABEL[k]}: #${v.toUpperCase()}`}>
              <span className="h-3 w-3 shrink-0 rounded-[2px] border border-white/20" style={{ backgroundColor: `#${v}` }} />
              <span className="truncate opacity-80">{ROLE_LABEL[k]}</span>
            </span>
          ))}
        </div>
        <pre className={`max-h-48 overflow-auto rounded-[4px] bg-black/60 p-2 font-mono text-[11px] text-ft-ink/80 ${styles.scrollContainer}`}>{code}</pre>
      </section>
    </div>
  );
}

// Interfaz de ejemplo pintada con los papeles de la paleta
function UiPreview({ r }) {
  const c = (k) => `#${r[k]}`;
  return (
    <div className="overflow-hidden rounded-[6px] border border-white/10 text-[12px]" style={{ backgroundColor: c("background"), color: c("text") }}>
      <div className="flex items-center gap-2 px-3 py-2" style={{ backgroundColor: c("primary"), color: c("onPrimary") }}>
        <span className="font-bold">Mi app</span>
        <span className="ml-auto opacity-80">Inicio</span>
        <span className="opacity-80">Precios</span>
        <span className="rounded-[3px] px-2 py-0.5 font-bold" style={{ backgroundColor: c("accent"), color: `#${readable(r.accent).slice(1)}` }}>
          Entrar
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        <div className="col-span-2">
          <div className="text-base font-bold">Bienvenido de nuevo</div>
          <div style={{ color: c("muted") }}>Así se ven tus colores en una interfaz real.</div>
        </div>
        {["Ventas", "Usuarios"].map((t, i) => (
          <div key={t} className="rounded-[4px] p-2" style={{ backgroundColor: c("surface"), borderTop: `3px solid ${i ? c("secondary") : c("primary")}` }}>
            <div style={{ color: c("muted") }}>{t}</div>
            <div className="text-lg font-bold">{i ? "1.284" : "$ 8.430"}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: `${c("muted")}40` }}>
              <div className="h-full rounded-full" style={{ width: i ? "62%" : "80%", backgroundColor: i ? c("secondary") : c("primary") }} />
            </div>
          </div>
        ))}
        <div className="col-span-2 flex gap-2">
          <span className="flex items-center gap-1 rounded-[4px] px-3 py-1.5 font-bold" style={{ backgroundColor: c("primary"), color: c("onPrimary") }}>
            <IconCheck size={14} /> Guardar
          </span>
          <span className="rounded-[4px] px-3 py-1.5 font-bold" style={{ backgroundColor: c("secondary"), color: c("onSecondary") }}>
            Secundario
          </span>
          <span className="rounded-[4px] px-3 py-1.5 font-bold" style={{ border: `1px solid ${c("primary")}`, color: c("primary") }}>
            Cancelar
          </span>
        </div>
      </div>
    </div>
  );
}
