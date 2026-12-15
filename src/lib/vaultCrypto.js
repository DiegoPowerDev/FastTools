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

// Generador de contraseñas sin sesgo (rechazo de valores fuera de rango)
export function generatePassword(length = 20, { symbols = true } = {}) {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789" + (symbols ? "!@#$%^&*-_=+?" : "");
  const out = [];
  const limit = 256 - (256 % chars.length);
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < limit && out.length < length) out.push(chars[b % chars.length]);
    }
  }
  return out.join("");
}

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
