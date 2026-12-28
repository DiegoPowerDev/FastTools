// Paleta del tema: a partir de los colores que elige el usuario (fondo, acento,
// acento secundario y texto de lectura) se derivan el resto, con contraste mínimo.
// Los dos últimos son opcionales: vacíos = automático.
//   - accent2 automático = el mismo acento (así los temas antiguos se ven igual)
//   - ink automático     = blanco (o casi negro) teñido con el acento, legible sobre el fondo

const HEX = /^#?[0-9a-fA-F]{6}$/;
export const isHex = (v) => typeof v === "string" && HEX.test(v);
export const normHex = (v) => (isHex(v) ? `#${v.replace("#", "").toLowerCase()}` : null);

const toRgb = (hex) => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
};
const toHex = (rgb) => `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("")}`;

/* ---------- contraste (WCAG) ---------- */
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

/** Mezcla a con b (t = 0 → a, t = 1 → b) en sRGB */
export const mix = (a, b, t) => {
  const A = toRgb(a);
  const B = toRgb(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};

/* ---------- OKLCH (para rotar el tono sin cambiar la luminosidad percibida) ---------- */
function rgbToOklch(hex) {
  const [r, g, b] = toRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function oklchToRgb(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam);
}
// Dentro del gamut sRGB: baja el croma hasta que quepa
function oklchToHex(L, C, H) {
  let c = C;
  for (let i = 0; i < 24; i++) {
    const rgb = oklchToRgb(L, c, H);
    if (rgb.every((v) => v >= -0.001 && v <= 1.001)) return toHex(rgb);
    c *= 0.9;
  }
  return toHex(oklchToRgb(L, 0, H));
}

/** Ajusta la luminosidad de un color hasta que contraste `min` con el fondo */
export function ensureContrast(color, bg, min) {
  if (contrast(color, bg) >= min) return color;
  const [L, C, H] = rgbToOklch(color);
  const up = luminance(bg) < 0.18; // fondo oscuro: aclarar; claro: oscurecer
  for (let i = 1; i <= 20; i++) {
    const c = oklchToHex(up ? L + ((1 - L) * i) / 20 : L * (1 - i / 20), C, H);
    if (contrast(c, bg) >= min) return c;
  }
  return up ? "#ffffff" : "#000000";
}

/** Acentos secundarios sugeridos: tonos rotados (acentos dobles estilo esports) */
export function suggestAccent2(accent, bg) {
  const [L, C, H] = rgbToOklch(accent);
  // Grises: versiones atenuada y más clara del mismo color
  if (C < 0.04) return [...new Set([mix(accent, bg, 0.35), mix(accent, "#ffffff", 0.5), "#38bdf8"].map((c) => ensureContrast(c, bg, 3)))];
  const l = Math.min(0.85, Math.max(0.62, L));
  const c = Math.max(C, 0.12);
  return [...new Set([210, 150, 35].map((d) => ensureContrast(oklchToHex(l, c, (H + d) % 360), bg, 3)))];
}

const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * Temas a partir de los colores dominantes de una imagen (k-means: [{ rgb: [r,g,b], share }]).
 * Fondo = tono dominante muy oscuro; acentos = los tonos más vivos, llevados a
 * luminosidad «neón» y con contraste mínimo. Devuelve hasta 3 variantes.
 */
export function themesFromClusters(clusters) {
  const cs = clusters
    .filter((c) => c.share > 0.003)
    .map((c) => {
      const hex = toHex(c.rgb.map((v) => v / 255));
      const [L, C, H] = rgbToOklch(hex);
      return { hex, L, C, H, share: c.share };
    });
  if (!cs.length) return [];
  const dominant = cs[0];
  // Tonos vivos: croma alto pesa más que la superficie que ocupan
  const vivid = cs
    .filter((c) => c.C >= 0.05 && c.L > 0.2)
    .map((c) => ({ ...c, score: c.C * (0.35 + Math.sqrt(c.share)) * (c.L > 0.35 && c.L < 0.92 ? 1 : 0.6) }))
    .sort((a, b) => b.score - a.score);

  const neon = (c, bg) => ensureContrast(oklchToHex(Math.min(0.82, Math.max(0.66, c.L)), Math.max(c.C, 0.13), c.H), bg, 4.5);
  const bgOf = (c, strong) => oklchToHex(strong ? 0.17 : 0.13, Math.min(c.C * (strong ? 0.6 : 0.35), strong ? 0.06 : 0.035), c.H);

  // Fondo sin color (gris, blanco y negro): acento neutro y acentos sugeridos
  if (!vivid.length) {
    const theme = bgOf(dominant, false);
    const accent = ensureContrast("#e5e7eb", theme, 7);
    return suggestAccent2("#38bdf8", theme).slice(0, 3).map((accent2, i) => ({ name: ["Del fondo", "Variante 2", "Variante 3"][i], theme, text: accent, accent2, ink: "" }));
  }
  const base = vivid[0];
  const second = vivid.find((c) => hueGap(c.H, base.H) >= 35);
  const third = vivid.find((c) => c !== base && c !== second && hueGap(c.H, base.H) >= 20);

  const make = (name, bgSrc, a1, a2, strong = false) => {
    const theme = bgOf(bgSrc, strong);
    const accent = neon(a1, theme);
    const accent2 = a2 ? neon(a2, theme) : suggestAccent2(accent, theme)[0];
    return { name, theme, text: accent, accent2, ink: "" };
  };
  const out = [
    make("Del fondo", dominant, base, second),
    make("Invertido", dominant, second || third || base, second ? base : null),
    make("Intenso", base, base, second || third, true),
  ];
  if (third) out.push(make("Alternativo", dominant, third, base));
  const seen = new Set();
  return out.filter((t) => {
    const k = `${t.theme}${t.text}${t.accent2}`;
    return !seen.has(k) && seen.add(k);
  }).slice(0, 3);
}

// Estilos del tema adaptativo → nombre de la variante de themesFromClusters
export const ADAPTIVE_STYLES = { fondo: "Del fondo", intenso: "Intenso", invertido: "Invertido" };
export function pickThemeStyle(themes, style) {
  return themes.find((t) => t.name === ADAPTIVE_STYLES[style]) || themes[0] || null;
}

// Cuánto cambia una paleta respecto a otra (0 = igual; ~0,1 = cambio visible)
const labOf = (hex) => {
  const [L, C, H] = rgbToOklch(hex);
  return [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
};
// Mezcla perceptual (OKLab) de dos colores: t = 0 → a, t = 1 → b
export function mixOklab(a, b, t) {
  // Un color inválido (vacío, #fff, rgb()…) daría #NaNNaNNaN: los estilos en
  // línea lo ignoran y el elemento queda blanco. Se usa el otro tal cual.
  a = normHex(a);
  b = normHex(b);
  if (!a || !b) return b || a || "#000000";
  const [x, y] = [labOf(a), labOf(b)];
  const L = x[0] + (y[0] - x[0]) * t;
  const A = x[1] + (y[1] - x[1]) * t;
  const B = x[2] + (y[2] - x[2]) * t;
  return oklchToHex(L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360);
}
/** Paleta intermedia entre dos temas (para transiciones graduales) */
/** ¿Paleta completa y válida? (lo que se puede aplicar sin riesgo) */
export const isPalette = (p) => !!p && isHex(p.theme) && isHex(p.text) && isHex(p.accent2) && (!p.ink || isHex(p.ink));

export function mixPalette(a, b, t) {
  if (!isPalette(a)) return b;
  return {
    theme: mixOklab(a.theme, b.theme, t),
    text: mixOklab(a.text, b.text, t),
    accent2: mixOklab(a.accent2, b.accent2, t),
    ink: t < 0.5 ? a.ink || "" : b.ink || "",
  };
}

export function paletteDistance(a, b) {
  if (!a || !b) return Infinity;
  return Math.max(
    ...["theme", "text", "accent2"].map((k) => {
      const [x, y] = [labOf(a[k]), labOf(b[k])];
      return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    }),
  );
}

/** Texto de lectura automático: neutro teñido con el acento y muy legible */
export function autoInk(bg, accent) {
  const dark = luminance(bg) < 0.18;
  const base = mix(dark ? "#ffffff" : "#0a0a0a", accent, dark ? 0.1 : 0.12);
  return ensureContrast(base, bg, 7);
}

// Estados (éxito, aviso, error): fijos, ajustados al fondo
const STATUS = { ok: "#22c55e", warn: "#f59e0b", danger: "#ef4444" };

/**
 * Paleta completa a partir de lo guardado.
 * @param {{ theme?: string, textTheme?: string, accent2Theme?: string, inkTheme?: string }} p
 */
export function buildPalette({ theme, textTheme, accent2Theme, inkTheme } = {}) {
  const bg = normHex(theme) || "#000000";
  const accent = normHex(textTheme) || "#b91c1c";
  const accent2 = normHex(accent2Theme) || accent;
  const ink = normHex(inkTheme) || autoInk(bg, accent);
  return {
    theme: bg,
    accent,
    accent2,
    accent2Set: !!normHex(accent2Theme),
    ink,
    muted: mix(ink, bg, 0.4),
    surface: mix(bg, accent, 0.06),
    border: mix(bg, accent, 0.35),
    ok: ensureContrast(STATUS.ok, bg, 3),
    warn: ensureContrast(STATUS.warn, bg, 3),
    danger: ensureContrast(STATUS.danger, bg, 3),
    // Avisos de legibilidad para el editor
    inkContrast: contrast(ink, bg),
    accentContrast: contrast(accent, bg),
    accent2Contrast: contrast(accent2, bg),
  };
}

const channels = (hex) => toRgb(hex).map((c) => Math.round(c * 255)).join(" ");

/** Variables CSS que publica ThemeVars (las -rgb son para Tailwind: text-ft-ink/70) */
export const paletteVars = (p) => ({
  "--ft-theme-rgb": channels(p.theme),
  "--ft-accent-rgb": channels(p.accent),
  "--ft-accent-2-rgb": channels(p.accent2),
  "--ft-ink-rgb": channels(p.ink),
  "--ft-muted-rgb": channels(p.muted),
  "--ft-ok-rgb": channels(p.ok),
  "--ft-warn-rgb": channels(p.warn),
  "--ft-danger-rgb": channels(p.danger),
  "--ft-theme": p.theme,
  "--ft-text": p.accent,
  "--ft-accent": p.accent,
  "--ft-accent-2": p.accent2,
  "--ft-ink": p.ink,
  "--ft-muted": p.muted,
  "--ft-tint": p.surface,
  "--ft-line": p.border,
  "--ft-ok": p.ok,
  "--ft-warn": p.warn,
  "--ft-danger": p.danger,
  // Solo con un acento secundario elegido (null = se quita la variable)
  "--ft-slash": p.accent2Set ? p.accent2 : null,
});
