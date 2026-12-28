// Exportar / importar los datos del usuario como JSON.
// El archivo se valida campo por campo antes de aplicarse: un archivo dañado
// o de otra versión nunca deja el store en un estado inválido.
import { PERSISTED_KEYS, migrateUserData } from "@/store/defaults";
import { normalizeAdaptive, persistedValue } from "@/store/liveTheme";

export const BACKUP_APP = "fasttools";
export const BACKUP_VERSION = 1;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const HEX = /^#[0-9a-fA-F]{6}$/;

/* ---------- Exportar ---------- */

// Convierte fechas (Date y Timestamp de Firestore) a { __date: ISO }
function toSerializable(value) {
  if (value == null) return value;
  if (value instanceof Date) return { __date: value.toISOString() };
  if (typeof value.toDate === "function") return { __date: value.toDate().toISOString() };
  if (Array.isArray(value)) return value.map(toSerializable);
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined && typeof v !== "function")
        .map(([k, v]) => [k, toSerializable(v)])
    );
  }
  return value;
}

export function buildBackup(state, mode) {
  const data = {};
  for (const key of PERSISTED_KEYS) {
    if (key in state && typeof state[key] !== "function") {
      // Con el tema adaptativo activo se exporta el tema elegido, no el del fondo
      data[key] = toSerializable(persistedValue(state, key));
    }
  }
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    source: mode,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function downloadJson(object, filename) {
  const blob = new Blob([JSON.stringify(object, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const backupFileName = () => {
  const d = new Date(); // fecha local, no UTC
  const pad = (n) => String(n).padStart(2, "0");
  return `fasttools-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
};

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/* ---------- Importar ---------- */

function reviveDates(value) {
  if (Array.isArray(value)) return value.map(reviveDates);
  if (value && typeof value === "object") {
    if (typeof value.__date === "string" && Object.keys(value).length === 1) {
      const d = new Date(value.__date);
      return isNaN(d) ? null : d;
    }
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, reviveDates(v)])
    );
  }
  return value;
}

const str = (v, max = 20000) => (typeof v === "string" ? v.slice(0, max) : "");
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

// Normaliza una lista de "casillas" (notas, links, colores): ids únicos y
// como mínimo tantas casillas como tiene el usuario ahora (nunca recorta datos).
function normalizeSlots(list, currentLength, mapItem, emptyItem) {
  if (!Array.isArray(list)) return null;
  const items = list.filter(isObj).slice(0, 200).map(mapItem);
  while (items.length < currentLength) items.push(emptyItem());
  return items.map((item, i) => ({ ...item, id: i + 1 }));
}

// La distribución de herramientas solo puede contener herramientas que
// existen en este modo; las que falten vuelven al header.
function normalizeAreas(toolbar, header, current) {
  const known = [...(current.toolbarArea || []), ...(current.headerArea || [])];
  const idByLabel = new Map(known.map((b) => [b.label, b.id]));
  const seen = new Set();
  const pick = (list) =>
    (Array.isArray(list) ? list : [])
      .map((b) => (isObj(b) ? b.label : null))
      .filter((label) => idByLabel.has(label) && !seen.has(label) && seen.add(label))
      .map((label) => ({ id: idByLabel.get(label), label }));
  const toolbarArea = pick(toolbar);
  const headerArea = pick(header);
  for (const b of known) {
    if (!seen.has(b.label)) headerArea.push({ id: b.id, label: b.label });
  }
  return { toolbarArea, headerArea };
}

/**
 * Valida un archivo de backup y devuelve los cambios a aplicar.
 * @returns {{ data: object, summary: string[] }}
 * @throws Error con un mensaje legible si el archivo no es válido
 */
export function parseBackup(text, { mode, current }) {
  if (text.length > MAX_FILE_BYTES) throw new Error("El archivo es demasiado grande (máx. 2 MB).");
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("No es un archivo JSON válido.");
  }
  if (!isObj(file) || file.app !== BACKUP_APP || !isObj(file.data)) {
    throw new Error("Este archivo no es una copia de seguridad de FastTools.");
  }
  if (typeof file.version !== "number" || file.version > BACKUP_VERSION) {
    throw new Error("Esta copia se hizo con una versión más reciente de FastTools.");
  }

  const raw = migrateUserData(file.data);
  const src = reviveDates({ ...file.data, ...raw });
  const data = {};
  const summary = [];
  const count = (list, filled) => list.filter(filled).length;

  const notes = normalizeSlots(
    src.notes,
    current.notes?.length ?? 32,
    (n) => ({
      title: str(n.title, 200),
      content: str(n.content),
      color1: HEX.test(n.color1) ? n.color1 : "",
      color2: HEX.test(n.color2) ? n.color2 : "#FAFAFA",
      ...(str(n.folder, 60) && { folder: str(n.folder, 60) }),
    }),
    () => ({ title: "", content: "", color1: "", color2: "#FAFAFA" })
  );
  if (notes) {
    data.notes = notes;
    summary.push(plural(count(notes, (n) => n.title || n.content), "nota"));
  }

  const links = normalizeSlots(
    src.links,
    current.links?.length ?? 32,
    (l) => ({ nombre: str(l.nombre, 200), link: str(l.link, 2000), icono: str(l.icono, 2000) }),
    () => ({ nombre: "", link: "", icono: "" })
  );
  if (links) {
    data.links = links;
    summary.push(plural(count(links, (l) => l.nombre || l.link), "enlace", "enlaces"));
  }

  const colors = normalizeSlots(
    src.colors,
    current.colors?.length ?? 48,
    (c) => ({
      nombre: str(c.nombre, 200),
      color: /^[0-9a-fA-F]{6}$/.test(c.color) ? c.color : "",
    }),
    () => ({ nombre: "", color: "" })
  );
  if (colors) {
    data.colors = colors;
    summary.push(plural(count(colors, (c) => c.color), "color", "colores"));
  }

  if (HEX.test(src.theme) && HEX.test(src.textTheme)) {
    data.theme = src.theme;
    data.textTheme = src.textTheme;
    // Opcionales (copias antiguas no los traen): vacío = automático
    data.accent2Theme = HEX.test(src.accent2Theme) ? src.accent2Theme : "";
    data.inkTheme = HEX.test(src.inkTheme) ? src.inkTheme : "";
    if (src.adaptiveTheme) data.adaptiveTheme = normalizeAdaptive(src.adaptiveTheme);
    summary.push("tema");
  }

  if (Array.isArray(src.toolbarArea) || Array.isArray(src.headerArea)) {
    Object.assign(data, normalizeAreas(src.toolbarArea, src.headerArea, current));
    summary.push("distribución de herramientas");
  }

  for (const key of ["displayColors", "displayLinks"]) {
    if (typeof src[key] === "boolean") data[key] = src[key];
  }
  for (const key of ["api", "socketApi"]) {
    if (typeof src[key] === "string") data[key] = str(src[key], 2000);
  }

  if (Array.isArray(src.noteFolders)) {
    data.noteFolders = [...new Set(src.noteFolders.map((f) => str(f, 60)).filter(Boolean))].slice(0, 50);
  }
  if (Array.isArray(src.favoriteFolders)) {
    data.favoriteFolders = [...new Set(src.favoriteFolders.map((f) => str(f, 60)).filter(Boolean))].slice(0, 50);
  }
  if (Array.isArray(src.gradients)) {
    const types = ["linear", "radial", "conic"];
    data.gradients = src.gradients
      .filter((g) => isObj(g) && types.includes(g.type) && Array.isArray(g.stops))
      .map((g) => ({
        type: g.type,
        angle: Number.isFinite(g.angle) ? Math.max(0, Math.min(360, Math.round(g.angle))) : 90,
        stops: g.stops
          .filter((s) => Array.isArray(s) && /^[0-9a-f]{6}$/i.test(String(s[0])) && Number.isFinite(s[1]))
          .slice(0, 8)
          .map(([c, p]) => [String(c).toLowerCase(), Math.max(0, Math.min(100, Math.round(p)))]),
      }))
      .filter((g) => g.stops.length >= 2)
      .slice(0, 30);
    if (data.gradients.length) summary.push(plural(data.gradients.length, "degradado"));
  }
  if (Number.isFinite(src.restMinutes)) data.restMinutes = Math.max(0, Math.min(120, src.restMinutes));

  // Probador de API: colecciones de peticiones y entornos
  if (Array.isArray(src.apiCollections)) {
    data.apiCollections = src.apiCollections
      .filter(isObj)
      .slice(0, 50)
      .map((c) => ({
        id: str(c.id, 60) || crypto.randomUUID(),
        name: str(c.name, 80) || "Colección",
        requests: (Array.isArray(c.requests) ? c.requests : [])
          .filter(isObj)
          .slice(0, 200)
          .map((r) => ({
            id: str(r.id, 60) || crypto.randomUUID(),
            name: str(r.name, 120),
            method: str(r.method, 10) || "GET",
            url: str(r.url, 4000),
            headers: str(r.headers, 20000),
            body: str(r.body, 100000),
          })),
      }));
    summary.push(plural(data.apiCollections.length, "colección", "colecciones"));
  }
  if (isObj(src.apiEnv) && Array.isArray(src.apiEnv.envs)) {
    const envs = src.apiEnv.envs
      .filter(isObj)
      .slice(0, 20)
      .map((e) => ({
        name: str(e.name, 60) || "Entorno",
        vars: (Array.isArray(e.vars) ? e.vars : [])
          .filter(isObj)
          .slice(0, 100)
          .map((v) => ({ key: str(v.key, 100), value: str(v.value, 5000) })),
      }));
    if (envs.length) {
      const active = Number.isInteger(src.apiEnv.active) ? src.apiEnv.active : 0;
      data.apiEnv = { active: Math.min(Math.max(0, active), envs.length - 1), envs };
    }
  }

  // Baúl de contraseñas (solo cuentas): se copia tal cual, ya va cifrado
  if (mode === "user" && isObj(src.vault) && ["salt", "iv", "data"].every((k) => typeof src.vault[k] === "string" && src.vault[k].length < 2_000_000)) {
    data.vault = {
      v: 1,
      salt: src.vault.salt,
      iv: src.vault.iv,
      data: src.vault.data,
      iter: Number.isInteger(src.vault.iter) ? src.vault.iter : 310000,
    };
    summary.push("baúl de contraseñas (cifrado)");
  }

  // Rotación de fondos (solo cuentas)
  if (mode === "user" && isObj(src.rotation)) {
    const okUrl = (v) => typeof v === "string" && /^(https:\/\/|\/)[^\s]*$/.test(v);
    data.rotation = {
      enabled: !!src.rotation.enabled,
      minutes: Number.isFinite(src.rotation.minutes) ? Math.max(1, Math.min(1440, src.rotation.minutes)) : 30,
      source: ["all", "images", "videos"].includes(src.rotation.source) ? src.rotation.source : "all",
      offset: Number.isFinite(src.rotation.offset) ? Math.max(0, Math.min(100000, Math.round(src.rotation.offset))) : 0,
      items: (Array.isArray(src.rotation.items) ? src.rotation.items : [])
        .filter((i) => isObj(i) && okUrl(i.url))
        .slice(0, 30)
        .map((i) => ({ type: i.type === "video" ? "video" : "image", url: i.url })),
    };
  }

  // Fondos: el modo visitante solo admite imágenes
  const isUrl = (v) => typeof v === "string" && /^(https:\/\/|\/)[^\s]*$/.test(v);
  const bgType = src.backgroundType === "video" ? "video" : "image";
  if (isUrl(src.background) && (mode === "user" || bgType === "image")) {
    data.background = src.background;
    if (isUrl(src.mobileBackground)) data.mobileBackground = src.mobileBackground;
    if (mode === "user") data.backgroundType = bgType;
    summary.push("fondo de pantalla");
  }

  // Agenda (solo cuentas)
  if (mode === "user" && Array.isArray(src.task)) {
    const tasks = src.task
      .filter((t) => isObj(t) && Number.isFinite(t.id) && t.startDate instanceof Date && t.endDate instanceof Date)
      .map((t) => ({ ...t, notes: Array.isArray(t.notes) ? t.notes.filter(isObj) : [] }));
    data.task = tasks;
    const maxId = tasks.reduce((m, t) => Math.max(m, t.id), 0);
    // El contador nunca retrocede: cada id de tarea tiene su carpeta de archivos
    data.lastTaskId = Math.max(
      Number.isFinite(src.lastTaskId) ? src.lastTaskId : 0,
      current.lastTaskId ?? 0,
      maxId
    );
    summary.push(plural(tasks.length, "tarea"));
  }

  if (!summary.length) throw new Error("La copia de seguridad no contiene datos para importar.");
  return { data, summary };
}
