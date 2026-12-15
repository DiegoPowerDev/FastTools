// Íconos pixel-art propios (10×10) para las tareas. Se elige uno por palabras
// clave del nombre; si no hay coincidencia: pergamino (tarea) o reloj de arena (rutina).

const ICONS = {
  scroll: {
    px: [".aaaaaaaa.", "abccccccba", ".acccccca.", ".acbbbbca.", ".acccccca.", ".acbbbcca.", ".acccccca.", ".acbbbbca.", "abccccccba", ".aaaaaaaa."],
    c: { a: "#7a4b22", b: "#8c7b6b", c: "#f1e3b5" },
  },
  hourglass: {
    px: ["aaaaaaaaaa", ".abbbbbba.", ".acccccca.", "..acccca..", "...acca...", "...abba...", "..abbcba..", ".abbcccba.", ".acccccca.", "aaaaaaaaaa"],
    c: { a: "#8b5a2b", b: "#bde0fe", c: "#f5d76e" },
  },
  disk: {
    px: ["aaaaaaaa..", "accccccab.", "accccccaab", "acccccccaa", "aaaaaaaaaa", "aabbbbbbaa", "abddddddba", "abbbbbbbba", "abddddddba", "aaaaaaaaaa"],
    c: { a: "#3b5bdb", b: "#e9ecef", c: "#adb5bd", d: "#868e96" },
  },
  mail: {
    px: ["..........", "aaaaaaaaaa", "abbccccbba", "acbbccbbca", "accbbbbcca", "acccbbccca", "acccccccca", "acccccccca", "aaaaaaaaaa", ".........."],
    c: { a: "#5c4033", b: "#c0392b", c: "#f8f0e3" },
  },
  coin: {
    px: ["...aaaa...", "..abbbba..", ".abccccba.", "abccddccba", "abcdccdcba", "abcdccdcba", "abccddccba", ".abccccba.", "..abbbba..", "...aaaa..."],
    c: { a: "#8a6d0b", b: "#d4a017", c: "#f7d154", d: "#8a6d0b" },
  },
  book: {
    px: ["aaaaaaaaa.", "abbbbbbbac", "abddddbbac", "abbbbbbbac", "abddbbbbac", "abbbbbbbac", "abbbbbbbac", "abbbbbbbac", "aaaaaaaaac", ".ccccccccc"],
    c: { a: "#3d1f0f", b: "#8e3b2e", c: "#f5ecd7", d: "#f2c94c" },
  },
  monitor: {
    px: ["aaaaaaaaaa", "abbbbbbbba", "abcbbbbbba", "abbcbbbbba", "abcbddbbba", "abbbbbbbba", "aaaaaaaaaa", "....aa....", "..aaaaaa..", ".........."],
    c: { a: "#6b6b6b", b: "#0b1a10", c: "#4ade80", d: "#4ade80" },
  },
  heart: {
    px: ["..........", ".aa....aa.", "abba..abba", "acbbaabbba", "abbbbbbbba", ".abbbbbba.", "..abbbba..", "...abba...", "....aa....", ".........."],
    c: { a: "#5a0e0e", b: "#e03131", c: "#ffc9c9" },
  },
  bag: {
    px: ["...aaaa...", "..a....a..", "..a....a..", ".aaaaaaaa.", "abbbbbbbba", "abbcbbbbba", "abbbbbbbba", "abbbbbbbba", "abbbbbbbba", ".aaaaaaaa."],
    c: { a: "#4e342e", b: "#a0522d", c: "#d7a86e" },
  },
  phone: {
    px: ["..aaaaaa..", "..abbbba..", "..acccca..", "..acccca..", "..acccca..", "..acccca..", "..acccca..", "..abbbba..", "..abdbba..", "..aaaaaa.."],
    c: { a: "#222222", b: "#555555", c: "#74c0fc", d: "#dddddd" },
  },
};

const RULES = [
  [/backup|respaldo|copia|guardar|drive/i, "disk"],
  [/correo|mail|email|bandeja|newsletter/i, "mail"],
  [/pag(ar|o)|factura|dinero|banco|cobr|sueldo|impuesto|tarjeta/i, "coin"],
  [/estudi|curso|leer|libro|aprend|clase|examen|tarea de/i, "book"],
  [/web|c[oó]digo|deploy|bug|app|program|servidor|hosting|git|api|dise[nñ]o|wordpress|site/i, "monitor"],
  [/salud|m[eé]dic|gym|ejercicio|entren|correr|pastilla|dieta|dormir/i, "heart"],
  [/compra|super|mercado|tienda|pedido/i, "bag"],
  [/llamar|tel[eé]fono|whatsapp|mensaje|reuni[oó]n|cita/i, "phone"],
];

export function iconFor(name = "", routine = false) {
  for (const [re, id] of RULES) if (re.test(name)) return id;
  return routine ? "hourglass" : "scroll";
}

export default function PixelIcon({ id = "scroll", size = 40, className = "" }) {
  const icon = ICONS[id] ?? ICONS.scroll;
  const rects = [];
  icon.px.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const fill = icon.c[ch];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={fill} />);
    })
  );
  return (
    <svg viewBox="0 0 10 10" width={size} height={size} shapeRendering="crispEdges" className={className} aria-hidden="true">
      {rects}
    </svg>
  );
}
