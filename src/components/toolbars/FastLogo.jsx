"use client";
// Logo "FAST TOOLS": el efecto al pasar el mouse cambia según el tema.
// Los temas predefinidos tienen su propia animación y colores; un tema
// personalizado recibe una derivada del tono de su color de texto.
import { cn } from "@/lib/utils";

const PRESET_FX = {
  "#dc2626": { fx: "blade", a: "#ffffff", b: "#ff1f3d" }, // Carmesí: corte de katana
  "#38bdf8": { fx: "glitch", a: "#22d3ee", b: "#f472b6" }, // Cyber: glitch RGB
  "#22c55e": { fx: "scan", a: "#bbf7d0", b: "#22c55e" }, // Matrix: escáner
  "#e879f9": { fx: "synth", a: "#f472b6", b: "#22d3ee" }, // Synthwave: ecos retro
  "#f59e0b": { fx: "flare", a: "#fff7d6", b: "#f97316" }, // Ámbar: destello
  "#a3e635": { fx: "toxic", a: "#ecfccb", b: "#65a30d" }, // Tóxico: goteo
  "#f9a8d4": { fx: "bloom", a: "#fdf2f8", b: "#c084fc" }, // Sakura: florecer
  "#e5e7eb": { fx: "split", a: "#ffffff", b: "#6b7280" }, // Mono: partido
};

function hexToHsl(input) {
  let hex = String(input || "").trim().replace(/^#/, "");
  if (hex.length === 3) hex = hex.replace(/./g, "$&$&");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h =
    max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s * 100, l * 100];
}

export function logoFx(textTheme) {
  const key = `#${String(textTheme || "").replace(/^#/, "").toLowerCase()}`;
  if (PRESET_FX[key]) return PRESET_FX[key];
  const hsl = hexToHsl(key);
  if (!hsl) return PRESET_FX["#38bdf8"];
  const [h, s, l] = hsl;
  const c = (dh, sat, lig) => `hsl(${Math.round((h + dh + 360) % 360)} ${sat}% ${lig}%)`;
  if (s < 15) return { fx: "split", a: "#ffffff", b: c(0, s, Math.max(25, l - 40)) };
  const fx =
    h < 15 || h >= 345
      ? "blade"
      : h < 50
        ? "flare"
        : h < 90
          ? "toxic"
          : h < 160
            ? "scan"
            : h < 250
              ? "glitch"
              : h < 300
                ? "synth"
                : "bloom";
  const pal = {
    blade: ["#ffffff", c(-6, 95, 55)],
    flare: [c(12, 100, 92), c(-15, 95, 55)],
    toxic: [c(10, 90, 88), c(-10, 80, 38)],
    scan: [c(0, 80, 85), c(0, 80, 50)],
    glitch: [c(-20, 90, 60), c(150, 90, 68)],
    synth: [c(30, 90, 70), c(180, 90, 60)],
    bloom: [c(0, 90, 95), c(-40, 80, 72)],
  };
  return { fx, a: pal[fx][0], b: pal[fx][1] };
}

export default function FastLogo({ textTheme, className, style }) {
  const { fx, a, b } = logoFx(textTheme);
  return (
    <span
      data-text="FAST TOOLS"
      data-fx={fx}
      style={{ "--logo-a": a, "--logo-b": b, ...style }}
      className={cn("ft-logo", className)}
    >
      FAST TOOLS
    </span>
  );
}
