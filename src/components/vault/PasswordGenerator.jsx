"use client";
// Generador del baúl: contraseñas, UUID y tokens. Usa el azar criptográfico del
// navegador y no guarda nada: los recientes viven solo mientras está abierto.
import { useCallback, useEffect, useState } from "react";
import { ArrowsClockwiseIcon, CopyIcon } from "@phosphor-icons/react";
import { CHAR_SETS, generatePassword, generateToken, passwordBits } from "@/lib/vaultCrypto";

const KINDS = [
  ["password", "Contraseña"],
  ["uuid", "UUID"],
  ["token", "Token"],
];
const GROUPS = [
  ["lower", "a-z", "Minúsculas"],
  ["upper", "A-Z", "Mayúsculas"],
  ["digits", "0-9", "Números"],
  ["symbols", "!#$", "Símbolos"],
];
const levelOf = (bits) =>
  bits >= 100
    ? { label: "Muy fuerte", pct: 1, color: "var(--ft-ok)" }
    : bits >= 72
      ? { label: "Fuerte", pct: 0.78, color: "var(--ft-ok)" }
      : bits >= 50
        ? { label: "Aceptable", pct: 0.52, color: "var(--ft-warn)" }
        : { label: "Débil", pct: 0.25, color: "var(--ft-danger)" };

// onUse(valor): acción principal · onCopy(valor): copiar
export default function PasswordGenerator({ onUse, useLabel, onCopy, theme, textTheme }) {
  const [kind, setKind] = useState("password");
  const [length, setLength] = useState(20);
  const [groups, setGroups] = useState({ lower: true, upper: true, digits: true, symbols: true });
  const [value, setValue] = useState("");
  const [recent, setRecent] = useState([]);

  const generate = useCallback(() => {
    const v = kind === "uuid" ? crypto.randomUUID() : kind === "token" ? generateToken(length) : generatePassword(length, groups);
    setValue(v);
    setRecent((r) => [v, ...r.filter((x) => x !== v)].slice(0, 4));
  }, [kind, length, groups]);
  useEffect(generate, [generate]);

  const toggle = (k) =>
    setGroups((g) => {
      const next = { ...g, [k]: !g[k] };
      return Object.values(next).some(Boolean) ? next : g; // siempre queda uno
    });

  const pool = GROUPS.reduce((n, [k]) => n + (groups[k] ? CHAR_SETS[k].length : 0), 0);
  const bits = kind === "uuid" ? 122 : kind === "token" ? length * 4 : passwordBits(length, pool);
  const level = levelOf(bits);
  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  const chipClass = "rounded-[3px] px-2.5 py-1 font-mono text-[11px] font-bold";

  return (
    <div className="flex flex-col gap-3" style={{ color: textTheme }}>
      <div className="flex gap-1" role="group" aria-label="Tipo de clave">
        {KINDS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} style={chip(kind === id)} className={`${chipClass} uppercase`}>
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-[4px] bg-black/40 p-3" style={{ outline: `1px solid ${textTheme}40` }}>
        <div className="flex items-start gap-2">
          <output aria-label="Clave generada" className="min-h-[2.75rem] flex-1 select-all break-all font-mono text-sm leading-relaxed text-ft-ink">
            {value}
          </output>
          <button type="button" onClick={generate} aria-label="Generar otra" title="Generar otra" className="shrink-0 rounded-[3px] p-1 opacity-80 hover:bg-white/10 hover:opacity-100 active:scale-90">
            <ArrowsClockwiseIcon size={18} />
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2 font-mono text-[10px]" style={{ color: level.color }}>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full origin-left transition-transform" style={{ backgroundColor: level.color, transform: `scaleX(${level.pct})` }} />
          </div>
          {level.label} · {Math.round(bits)} bits
        </div>
      </div>

      {kind !== "uuid" && (
        <label className="flex items-center gap-3 font-mono text-[11px]">
          <span className="opacity-70">Longitud</span>
          <input type="range" min={8} max={64} value={length} onChange={(e) => setLength(+e.target.value)} style={{ accentColor: textTheme }} className="min-w-0 flex-1" />
          <span className="w-6 text-right font-bold tabular-nums">{length}</span>
        </label>
      )}
      {kind === "password" && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Caracteres incluidos">
          {GROUPS.map(([k, label, name]) => (
            <button key={k} type="button" aria-pressed={groups[k]} aria-label={name} title={name} onClick={() => toggle(k)} style={chip(groups[k])} className={chipClass}>
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => onCopy(value)} style={chip(false)} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[4px] text-xs font-bold uppercase hover:bg-white/10">
          <CopyIcon size={16} /> Copiar
        </button>
        <button type="button" onClick={() => onUse(value)} style={chip(true)} className="ft-grad h-9 flex-1 rounded-[4px] text-xs font-bold uppercase hover:opacity-90">
          {useLabel}
        </button>
      </div>

      {recent.length > 1 && (
        <div className="flex flex-col gap-0.5 font-mono text-[11px]">
          <span className="text-[10px] opacity-60">Anteriores (no se guardan) · clic para recuperar</span>
          {recent.slice(1).map((r) => (
            <button key={r} type="button" onClick={() => setValue(r)} className="truncate rounded-[3px] px-1 py-0.5 text-left text-ft-ink/60 hover:bg-white/10 hover:text-ft-ink">
              {r}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
