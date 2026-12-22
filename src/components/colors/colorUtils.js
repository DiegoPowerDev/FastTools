/* ---------- utilidades de color (los datos guardan el hex sin "#") ---------- */
export const clean = (c) => String(c || "").trim().replace(/^#+/, "").toLowerCase();
export const isHex = (c) => /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean(c));
export const full = (c) => {
  const v = clean(c);
  return v.length === 3 ? v.split("").map((x) => x + x).join("") : v;
};
export const toRgb = (c) => {
  const n = parseInt(full(c), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const toHsl = (c) => {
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
export const fromHsl = (h, s, l) => {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
};
export const luminance = (c) => {
  const ch = toRgb(c).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
export const readable = (c) => (luminance(c) > 0.4 ? "#111111" : "#ffffff");

export const FORMATS = {
  HEX: (c) => `#${full(c).toUpperCase()}`,
  RGB: (c) => `rgb(${toRgb(c).join(", ")})`,
  HSL: (c) => {
    const [h, s, l] = toHsl(c);
    return `hsl(${h}, ${s}%, ${l}%)`;
  },
};

// Formatos que se muestran (y copian) en el panel inferior
export const ALL_FORMATS = {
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

export const harmonies = (c) => {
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

export const isFilled = (c) => !!(c?.color && isHex(c.color));
export const slug = (s, i) => (s || `color-${i + 1}`).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `color-${i + 1}`;

