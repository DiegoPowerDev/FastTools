// Cifrado del baúl de contraseñas, 100 % en el navegador (Web Crypto).
// - La clave se deriva de la contraseña maestra con PBKDF2-SHA256.
// - El contenido se cifra con AES-256-GCM (cada guardado usa un IV nuevo).
// - En Firestore solo se guarda { v, salt, iv, data, iter }: texto cifrado.
//   Sin la contraseña maestra nadie puede leerlo (tampoco el servidor).
const ITERATIONS = 310000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (buf) => {
  let s = "";
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
};
const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export async function deriveKey(password, saltB64, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: fromB64(saltB64), iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export const newSalt = () => toB64(crypto.getRandomValues(new Uint8Array(16)));

export async function encryptVault(key, salt, content, iterations = ITERATIONS) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(content)));
  return { v: 1, salt, iter: iterations, iv: toB64(iv), data: toB64(data) };
}

// Lanza un error si la contraseña es incorrecta (AES-GCM verifica la integridad)
export async function decryptVault(key, blob) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(blob.iv) }, key, fromB64(blob.data));
  const content = JSON.parse(dec.decode(plain));
  return {
    passwords: Array.isArray(content?.passwords) ? content.passwords : [],
    recovery: Array.isArray(content?.recovery) ? content.recovery : [],
  };
}

export const isVaultBlob = (v) =>
  !!v && typeof v === "object" && [v.salt, v.iv, v.data].every((x) => typeof x === "string" && x.length > 0);

// Grupos de caracteres del generador, sin los que se confunden (l, I, O, 0, 1)
export const CHAR_SETS = {
  lower: "abcdefghijkmnopqrstuvwxyz",
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  digits: "23456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
};

// Entero aleatorio en [0, n) sin sesgo (rechaza los valores fuera de rango)
function randomInt(n) {
  const a = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(a);
  while (a[0] >= limit);
  return a[0] % n;
}

// Contraseña con al menos un carácter de cada grupo elegido
export function generatePassword(length = 20, { lower = true, upper = true, digits = true, symbols = true } = {}) {
  const on = { lower, upper, digits, symbols };
  const sets = Object.keys(CHAR_SETS).filter((k) => on[k]).map((k) => CHAR_SETS[k]);
  if (!sets.length) return "";
  const all = sets.join("");
  const out = sets.map((s) => s[randomInt(s.length)]);
  while (out.length < length) out.push(all[randomInt(all.length)]);
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}

// Token hexadecimal de `length` caracteres
export const generateToken = (length = 32) =>
  Array.from(crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2))), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length);

export const passwordBits = (length, pool) => length * Math.log2(Math.max(1, pool));

export function strength(pw = "") {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^\w]/.test(pw)) score++;
  const level = score <= 2 ? 0 : score <= 4 ? 1 : 2;
  return [
    { label: "Débil", color: "#f87171", pct: 0.33 },
    { label: "Aceptable", color: "#facc15", pct: 0.66 },
    { label: "Fuerte", color: "#4ade80", pct: 1 },
  ][level];
}
