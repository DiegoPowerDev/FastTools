"use client";
// Tema personalizado de 4 colores (lo usan los menús con cuenta y de visitante).
// Cada papel se elige de los colores guardados o con el selector libre; el
// acento secundario y el texto de lectura pueden quedar en automático.
import { useEffect, useMemo, useRef, useState } from "react";
import { IconAlertTriangle, IconWand } from "@tabler/icons-react";
import ColorGrill from "./colorGrill";
import ColorGrillMobile from "./colorGrillMobile";
import { buildPalette, normHex, suggestAccent2 } from "@/lib/palette";

const ROLES = [
  { id: "theme", label: "Fondo", hint: "Color de las tarjetas y cabeceras (antes «Tema»)" },
  { id: "accent", label: "Acento", hint: "Bordes, botones, títulos y brillos (antes «Texto»)" },
  { id: "accent2", label: "Acento 2", hint: "Detalles: franjas, barra de los títulos, segundo color" },
  { id: "ink", label: "Lectura", hint: "Texto largo: notas, listas, transcripciones" },
];

// Campo guardado de cada papel
const FIELD = { theme: "theme", accent: "textTheme", accent2: "accent2Theme", ink: "inkTheme" };

export default function ThemeEditor({ colors = [], theme, textTheme, accent2Theme, inkTheme, setTheme, setTextTheme, setAccent2Theme, setInkTheme, isDesktop }) {
  const [role, setRole] = useState("accent");
  const p = useMemo(() => buildPalette({ theme, textTheme, accent2Theme, inkTheme }), [theme, textTheme, accent2Theme, inkTheme]);

  const roleInfo = {
    theme: { value: p.theme, set: setTheme, auto: false },
    accent: { value: p.accent, set: setTextTheme, auto: false },
    accent2: { value: p.accent2, set: setAccent2Theme, auto: !normHex(accent2Theme) },
    ink: { value: p.ink, set: setInkTheme, auto: !normHex(inkTheme) },
  }[role];
  const roleLabel = ROLES.find((r) => r.id === role).label.toLowerCase();

  // Selector libre: vista previa al instante, guardado al soltar (sin escribir en cada movimiento)
  const [draft, setDraft] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => setDraft(null), [role]);
  const pick = (hex) => {
    setDraft(hex);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      roleInfo.set(hex.replace("#", ""));
      setDraft(null);
    }, 350);
  };

  const suggestions = useMemo(() => suggestAccent2(p.accent, p.theme), [p.accent, p.theme]);
  const chip = (on) => (on ? { backgroundColor: p.accent, color: p.theme } : { color: p.accent, outline: `1px solid ${p.accent}50` });

  const warnings = [];
  if (p.inkContrast < 4.5) warnings.push("El texto de lectura se lee mal sobre el fondo");
  if (p.accentContrast < 3) warnings.push("El acento casi no se distingue del fondo");
  if (p.accent2Contrast < 3 && p.accent2Set) warnings.push("El acento 2 casi no se distingue del fondo");

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="ft-section-label w-full !mb-0">Personalizado</div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="tablist" aria-label="Color a editar">
        {ROLES.map((r) => {
          const on = role === r.id;
          const value = { theme: p.theme, accent: p.accent, accent2: p.accent2, ink: p.ink }[r.id];
          const auto = (r.id === "accent2" && !normHex(accent2Theme)) || (r.id === "ink" && !normHex(inkTheme));
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={on}
              title={auto ? `${r.hint} · automático` : r.hint}
              onClick={() => setRole(r.id)}
              style={{ backgroundColor: p.theme, color: p.accent, outline: on ? `2px solid ${p.accent}` : `1px solid ${p.accent}40` }}
              className={`flex items-center gap-2 rounded-[4px] px-2 py-1.5 text-left font-mono text-[11px] font-bold uppercase transition-opacity ${on ? "" : "opacity-60 hover:opacity-90"}`}
            >
              {/* Borde discontinuo = automático */}
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-[3px]" style={{ backgroundColor: value, border: auto ? `1px dashed ${p.ink}` : `1px solid ${p.accent}60` }} />
              <span className="min-w-0 truncate">{r.label}</span>
              {auto && <span className="sr-only">(automático)</span>}
            </button>
          );
        })}
      </div>

      <div style={{ border: `1px solid ${p.accent}` }} className="flex w-full flex-col gap-2 rounded p-2">
        <p className="font-mono text-[10px] opacity-70" style={{ color: p.ink }}>
          {ROLES.find((r) => r.id === role).hint}
        </p>

        {(role === "accent2" || role === "ink") && (
          <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
            <button type="button" onClick={() => roleInfo.set("")} style={chip(roleInfo.auto)} className="rounded-[3px] px-2 py-0.5">
              {role === "accent2" ? "Igual que el acento" : "Automático (legible)"}
            </button>
            {role === "accent2" && (
              <>
                <span className="ml-1 flex items-center gap-1 opacity-70" style={{ color: p.ink }}>
                  <IconWand size={13} /> Sugeridos
                </span>
                {suggestions.map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={c}
                    aria-label={`Usar el acento 2 sugerido ${c}`}
                    onClick={() => roleInfo.set(c.replace("#", ""))}
                    style={{ backgroundColor: c, outline: !roleInfo.auto && roleInfo.value === c ? "2px solid white" : `1px solid ${p.accent}40` }}
                    className="h-6 w-6 rounded-[4px] transition-transform hover:-translate-y-0.5"
                  />
                ))}
              </>
            )}
          </div>
        )}

        <div className="flex items-start gap-2">
          <label className="flex shrink-0 cursor-pointer flex-col items-center gap-0.5 font-mono text-[9px] uppercase" style={{ color: p.ink }} title={`Elegir cualquier color de ${roleLabel}`}>
            <input
              type="color"
              value={draft || roleInfo.value}
              onChange={(e) => pick(e.target.value)}
              aria-label={`Elegir cualquier color de ${roleLabel}`}
              className="h-8 w-10 cursor-pointer rounded-[4px] border-0 bg-transparent p-0"
            />
            Otro
          </label>
          {colors.some((c) => c?.color) ? (
            isDesktop ? (
              <ColorGrill colors={colors} theme={roleInfo.value} setTheme={roleInfo.set} label={roleLabel} />
            ) : (
              <ColorGrillMobile colors={colors} theme={roleInfo.value} setTheme={roleInfo.set} label={roleLabel} />
            )
          ) : (
            <p className="font-mono text-[10px] opacity-60" style={{ color: p.ink }}>
              Guarda colores en la herramienta Colores para tenerlos aquí.
            </p>
          )}
        </div>
      </div>

      <Preview p={draft ? buildPalette({ theme, textTheme, accent2Theme, inkTheme, [FIELD[role]]: draft }) : p} />

      {warnings.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-[4px] p-2 font-mono text-[10px]" style={{ color: p.warn, outline: `1px solid ${p.warn}60` }} role="status">
          {warnings.map((w) => (
            <li key={w} className="flex items-center gap-1.5">
              <IconAlertTriangle size={13} className="shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Mini tarjeta con todos los papeles de la paleta
function Preview({ p }) {
  return (
    <div aria-label="Vista previa del tema" className="relative overflow-hidden rounded-[6px]" style={{ backgroundColor: p.theme, outline: `1px solid ${p.border}` }}>
      <span aria-hidden className="absolute left-0 top-0 h-[3px] w-16" style={{ backgroundColor: p.accent }} />
      <span aria-hidden className="absolute bottom-0 right-0 h-[3px] w-8" style={{ backgroundColor: p.accent2 }} />
      <span aria-hidden className="absolute right-2 top-1.5 h-[5px] w-7 opacity-80" style={{ background: `repeating-linear-gradient(-60deg, ${p.accent2} 0 2px, transparent 2px 6px)` }} />
      <div className="flex items-center gap-2 px-3 pt-3 font-display text-sm font-extrabold uppercase tracking-[0.12em]" style={{ color: p.accent }}>
        <span aria-hidden className="inline-block h-[0.95em] w-[0.32em] -skew-x-[18deg]" style={{ backgroundColor: p.accent2Set ? p.accent2 : p.accent }} />
        Vista previa
      </div>
      <div className="flex flex-col gap-2 p-3" style={{ backgroundColor: p.surface }}>
        <p className="text-sm leading-relaxed" style={{ color: p.ink }}>
          Así se lee el texto largo de tus notas y transcripciones.
        </p>
        <p className="font-mono text-[11px]" style={{ color: p.muted }}>
          Texto secundario · 27 dic 2026
        </p>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded-[3px] px-2 py-1 font-bold" style={{ backgroundColor: p.accent, color: p.theme }}>
            Botón
          </span>
          <span className="rounded-[3px] px-2 py-1 font-bold" style={{ outline: `1px solid ${p.accent2}`, color: p.accent2 }}>
            Etiqueta
          </span>
          {[
            [p.ok, "Hecho"],
            [p.warn, "Aviso"],
            [p.danger, "Vencida"],
          ].map(([c, t]) => (
            <span key={t} className="flex items-center gap-1" style={{ color: c }}>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
