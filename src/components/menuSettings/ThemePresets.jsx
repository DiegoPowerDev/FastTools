"use client";
import { useState } from "react";
import toast from "react-hot-toast";
import { IconLoader2, IconPhotoSpark } from "@tabler/icons-react";
import { kmeans, sampleCurrentBackground } from "@/lib/imagePalette";
import { themesFromClusters } from "@/lib/palette";

// Temas curados de 4 colores: fondo de las tarjetas (theme), acento (text),
// acento secundario (accent2) y texto de lectura (ink).
export const THEME_PRESETS = [
  { name: "Carmesí", theme: "#07090a", text: "#dc2626", accent2: "#fbbf24", ink: "#f7eaea" },
  { name: "Cyber", theme: "#050b18", text: "#38bdf8", accent2: "#a3e635", ink: "#e6f4fd" },
  { name: "Matrix", theme: "#020a04", text: "#22c55e", accent2: "#2dd4bf", ink: "#e3f9e8" },
  { name: "Synthwave", theme: "#0f0518", text: "#e879f9", accent2: "#22d3ee", ink: "#fbeefe" },
  { name: "Ámbar", theme: "#0c0802", text: "#f59e0b", accent2: "#ef4444", ink: "#fdf3e1" },
  { name: "Tóxico", theme: "#070b02", text: "#a3e635", accent2: "#d946ef", ink: "#f1fbe2" },
  { name: "Sakura", theme: "#140a10", text: "#f9a8d4", accent2: "#a78bfa", ink: "#fdf0f6" },
  { name: "Mono", theme: "#0a0a0a", text: "#e5e7eb", accent2: "#9ca3af", ink: "#f5f5f5" },
  { name: "Neón", theme: "#07050f", text: "#22d3ee", accent2: "#f43f5e", ink: "#e9f9fc" },
  { name: "Lava", theme: "#0d0604", text: "#f97316", accent2: "#facc15", ink: "#fdf0e6" },
  { name: "Ciberpunk", theme: "#0a0a10", text: "#facc15", accent2: "#06b6d4", ink: "#fdfae6" },
  { name: "Aurora", theme: "#040d12", text: "#34d399", accent2: "#818cf8", ink: "#e7f8f2" },
];

const same = (a, b) => (a || "").toLowerCase() === (b || "").toLowerCase();

// Activo si coinciden los 4 colores; los temas aplicados antes de existir los
// colores extra (sin acento 2 ni lectura) también cuentan como ese tema
export const isPresetActive = (p, { theme, textTheme, accent2Theme, inkTheme }) =>
  same(theme, p.theme) && same(textTheme, p.text) && ((same(accent2Theme, p.accent2) && same(inkTheme, p.ink)) || (!accent2Theme && !inkTheme));

const MODES = [
  ["off", "No", "El tema solo cambia cuando lo eliges tú"],
  ["change", "Al cambiar el fondo", "Al poner otra imagen o video (o al rotar el fondo) el tema toma sus colores"],
  ["live", "En vivo (video)", "Con un video de fondo, los colores cambian con las escenas; con imagen, como «al cambiar el fondo»"],
];
const STYLES = [
  ["fondo", "Del fondo", "El tono dominante y sus colores más vivos"],
  ["intenso", "Intenso", "Fondo de las tarjetas teñido con el color del fondo"],
  ["invertido", "Invertido", "Los dos acentos intercambiados"],
];

export default function ThemePresets({ theme, textTheme, accent2Theme, inkTheme, setPalette, adaptiveTheme, setAdaptiveTheme }) {
  const adaptive = adaptiveTheme || { mode: "off", style: "fondo" };
  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  const current = { theme, textTheme, accent2Theme, inkTheme };
  const [fromBg, setFromBg] = useState(null); // null | "busy" | [temas]

  // Lee el fondo que se ve ahora (o el fotograma actual del video) y propone temas
  const generate = async () => {
    setFromBg("busy");
    try {
      const pixels = await sampleCurrentBackground();
      if (!pixels.length) throw new Error("El fondo está vacío");
      const themes = themesFromClusters(kmeans(pixels, 8));
      if (!themes.length) throw new Error("No se encontraron colores en el fondo");
      setFromBg(themes);
    } catch (e) {
      setFromBg(null);
      toast.error(e?.message || "No se pudo leer el fondo");
    }
  };

  return (
    <section className="w-full" aria-label="Temas predefinidos">
      <div className="ft-section-label">Temas</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {THEME_PRESETS.map((p) => <PresetButton key={p.name} p={p} active={isPresetActive(p, current)} setPalette={setPalette} />)}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={generate}
          disabled={fromBg === "busy"}
          title="Crea un tema con los colores de tu fondo de pantalla (si es video, del fotograma actual)"
          style={{ color: textTheme, outline: `1px dashed ${textTheme}80` }}
          className="flex items-center gap-1.5 rounded-[4px] px-2.5 py-2 font-mono text-[11px] font-bold uppercase transition-transform hover:-translate-y-0.5 disabled:opacity-60"
        >
          {fromBg === "busy" ? <IconLoader2 size={15} className="animate-spin" /> : <IconPhotoSpark size={15} />}
          {Array.isArray(fromBg) ? "Generar otra vez" : "Tema desde el fondo"}
        </button>
        {Array.isArray(fromBg) &&
          fromBg.map((p) => <PresetButton key={p.name + p.text} p={p} active={isPresetActive(p, current)} setPalette={setPalette} compact />)}
      </div>

      {setAdaptiveTheme && (
        <div className="mt-3 flex flex-col gap-2 rounded-[4px] p-2 font-mono text-[11px]" style={{ color: textTheme, outline: `1px solid ${textTheme}30` }} role="group" aria-label="Tema adaptativo al fondo">
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-28 shrink-0 opacity-70">Adaptar al fondo</span>
            {MODES.map(([v, l, h]) => (
              <button key={v} type="button" title={h} aria-pressed={adaptive.mode === v} onClick={() => setAdaptiveTheme({ mode: v })} style={chip(adaptive.mode === v)} className="rounded-[3px] px-2 py-1">
                {l}
              </button>
            ))}
          </div>
          {adaptive.mode !== "off" && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="w-28 shrink-0 opacity-70">Estilo</span>
              {STYLES.map(([v, l, h]) => (
                <button key={v} type="button" title={h} aria-pressed={adaptive.style === v} onClick={() => setAdaptiveTheme({ style: v })} style={chip(adaptive.style === v)} className="rounded-[3px] px-2 py-1">
                  {l}
                </button>
              ))}
            </div>
          )}
          <p className="text-[10px] leading-relaxed opacity-60">
            {adaptive.mode === "off"
              ? "Haz que los colores del tema sigan a tu fondo de pantalla automáticamente."
              : "Tu tema guardado no cambia: si eliges un tema o un color a mano, el modo adaptativo se desactiva."}
          </p>
        </div>
      )}
    </section>
  );
}

function PresetButton({ p, active, setPalette, compact = false }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`Aplicar tema ${p.name}`}
      title={p.name}
      onClick={() => setPalette({ theme: p.theme, textTheme: p.text, accent2Theme: p.accent2, inkTheme: p.ink })}
      style={{
        backgroundColor: p.theme,
        color: p.ink || "#fafafa",
        borderColor: active ? p.text : `${p.text}55`,
        boxShadow: active ? `0 0 0 1px ${p.text}, 0 0 18px -4px ${p.text}` : undefined,
      }}
      className={`group relative flex items-center gap-2 overflow-hidden rounded-[4px] border px-2 py-2 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 active:scale-[0.97] ${compact ? "min-w-[7.5rem]" : ""}`}
    >
      <span aria-hidden className="relative flex h-4 w-6 shrink-0">
        <span className="absolute left-0 h-4 w-4 rounded-full" style={{ backgroundColor: p.text, boxShadow: `0 0 10px ${p.text}` }} />
        <span className="absolute right-0 h-4 w-4 rounded-full" style={{ backgroundColor: p.accent2, boxShadow: `0 0 0 2px ${p.theme}` }} />
      </span>
      <span className="truncate font-mono text-[11px] font-medium">{p.name}</span>
      {/* Franja inferior con los dos acentos */}
      <span aria-hidden className="absolute inset-x-0 bottom-0 flex h-[3px]">
        <span className="flex-[3]" style={{ backgroundColor: p.text }} />
        <span className="flex-1" style={{ backgroundColor: p.accent2 }} />
      </span>
    </button>
  );
}
