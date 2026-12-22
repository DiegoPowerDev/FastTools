// Utilidades del probador de API: generar código, historial local y
// comparación de respuestas.

const shellQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
const hasHeader = (h, name) => Object.keys(h).some((k) => k.toLowerCase() === name);

/** Cuerpo compacto si es JSON válido; si no, tal cual */
function compactBody(body) {
  const t = String(body ?? "").trim();
  if (!t) return "";
  try {
    return JSON.stringify(JSON.parse(t));
  } catch {
    return t;
  }
}
const isJSON = (t) => {
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
};

/**
 * @param {{method: string, url: string, headers: Record<string,string>, body?: string}} req
 * @param {"curl"|"fetch"|"axios"} lang
 */
export function generateCode(req, lang) {
  const { method, url } = req;
  const headers = { ...(req.headers || {}) };
  const body = compactBody(req.body);
  const json = body && isJSON(body);
  if (body && json && !hasHeader(headers, "content-type")) headers["Content-Type"] = "application/json";

  if (lang === "curl") {
    const parts = [`curl -X ${method} ${shellQuote(url)}`];
    for (const [k, v] of Object.entries(headers)) parts.push(`-H ${shellQuote(`${k}: ${v}`)}`);
    if (body) parts.push(`-d ${shellQuote(body)}`);
    return parts.join(" \\\n  ");
  }

  const hasHeaders = Object.keys(headers).length > 0;
  const headersJs = JSON.stringify(headers, null, 2).replace(/\n/g, "\n  ");
  const bodyJs = json ? JSON.stringify(JSON.parse(body), null, 2).replace(/\n/g, "\n  ") : JSON.stringify(body);

  if (lang === "fetch") {
    const opts = [`method: ${JSON.stringify(method)}`];
    if (hasHeaders) opts.push(`headers: ${headersJs}`);
    if (body) opts.push(`body: ${json ? `JSON.stringify(${bodyJs})` : bodyJs}`);
    return [
      `const res = await fetch(${JSON.stringify(url)}, {`,
      `  ${opts.join(",\n  ")},`,
      `});`,
      `const data = await res.${json || /json/i.test(headers.Accept ?? "") ? "json" : "text"}();`,
      `console.log(res.status, data);`,
    ].join("\n");
  }

  // axios
  const opts = [`method: ${JSON.stringify(method.toLowerCase())}`, `url: ${JSON.stringify(url)}`];
  if (hasHeaders) opts.push(`headers: ${headersJs}`);
  if (body) opts.push(`data: ${bodyJs}`);
  return [
    `import axios from "axios";`,
    ``,
    `const { status, data } = await axios({`,
    `  ${opts.join(",\n  ")},`,
    `});`,
    `console.log(status, data);`,
  ].join("\n");
}

/* ---------------- Historial (solo en este navegador) ---------------- */
const HISTORY_KEY = "ft-api-history";
export const HISTORY_MAX = 50;

export function loadHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
export function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX)));
  } catch {}
}

/* ---------------- Comparar respuestas ---------------- */
const MAX_LINES = 1500;

/**
 * Diferencia por líneas (LCS). Devuelve [{t: " "|"+"|"-", a?: n, b?: n, text}].
 * Por encima de MAX_LINES por lado compara solo el principio.
 */
export function diffLines(aText, bText) {
  const a = String(aText ?? "").split("\n").slice(0, MAX_LINES);
  const b = String(bText ?? "").split("\n").slice(0, MAX_LINES);
  const n = a.length;
  const m = b.length;
  // Tabla LCS de abajo hacia arriba
  const w = m + 1;
  const lcs = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ t: " ", a: i + 1, b: j + 1, text: a[i] });
      i++;
      j++;
    } else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) {
      out.push({ t: "-", a: i + 1, text: a[i] });
      i++;
    } else {
      out.push({ t: "+", b: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < n) out.push({ t: "-", a: i + 1, text: a[i++] });
  while (j < m) out.push({ t: "+", b: j + 1, text: b[j++] });
  return out;
}

/** Texto comparable de una respuesta: JSON con claves ordenadas */
export function comparableBody(response) {
  if (!response || response.error) return "";
  const d = response.data;
  if (typeof d === "string") return d;
  const sort = (v) =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])]))
        : v;
  return JSON.stringify(sort(d), null, 2);
}
