"use client";

// Temas curados: fondo de las tarjetas (theme) + color de acento (textTheme).
export const THEME_PRESETS = [
  { name: "Carmesí", theme: "#07090a", text: "#dc2626" },
  { name: "Cyber", theme: "#050b18", text: "#38bdf8" },
  { name: "Matrix", theme: "#020a04", text: "#22c55e" },
  { name: "Synthwave", theme: "#0f0518", text: "#e879f9" },
  { name: "Ámbar", theme: "#0c0802", text: "#f59e0b" },
  { name: "Tóxico", theme: "#070b02", text: "#a3e635" },
  { name: "Sakura", theme: "#140a10", text: "#f9a8d4" },
  { name: "Mono", theme: "#0a0a0a", text: "#e5e7eb" },
];

const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

export default function ThemePresets({ theme, textTheme, setTheme, setTextTheme }) {
  return (
    <section className="w-full" aria-label="Temas predefinidos">
      <div className="ft-section-label">Temas</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {THEME_PRESETS.map((p) => {
          const active = same(theme, p.theme) && same(textTheme, p.text);
          return (
            <button
              key={p.name}
              type="button"
              aria-pressed={active}
              aria-label={`Aplicar tema ${p.name}`}
              title={p.name}
              onClick={() => {
                // Los setters esperan el hex sin "#"
                setTheme(p.theme.slice(1));
                setTextTheme(p.text.slice(1));
              }}
              style={{
                backgroundColor: p.theme,
                color: p.text,
                borderColor: active ? p.text : `${p.text}55`,
                boxShadow: active ? `0 0 0 1px ${p.text}, 0 0 18px -4px ${p.text}` : undefined,
              }}
              className="group relative flex items-center gap-2 rounded-[4px] border px-2 py-2 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
            >
              <span
                aria-hidden
                className="h-4 w-4 shrink-0 rounded-full"
                style={{ backgroundColor: p.text, boxShadow: `0 0 10px ${p.text}` }}
              />
              <span className="truncate font-mono text-[11px] font-medium">{p.name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
