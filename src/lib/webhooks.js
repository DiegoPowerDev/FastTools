// Direcciones de prueba para recibir webhooks (herramienta «Webhooks» de la app de escritorio).
// Todo vive en R2, bajo «webhooks/», cifrado: el bucket se sirve por una URL pública y lo que llega
// puede traer datos de clientes. La clave sale de R2_SECRET_ACCESS_KEY: si esa clave cambia, las
// direcciones anteriores dejan de existir (el usuario crea otras).
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { deleteKey, deletePrefix, getOrNull, listKeys, putBuffer } from "@/lib/r2";

export const MAX_HOOKS = 5; // direcciones por cuenta
export const MAX_EVENTS = 50; // envíos guardados por dirección (se borran los más antiguos)
export const MAX_BYTES = 256 * 1024; // tamaño de un envío
export const DAYS = 7; // días que se conserva un envío
export const REPLIES = [200, 400, 401, 500]; // respuestas que se pueden simular
const PAGE_BYTES = 2_000_000; // por respuesta (Vercel corta en 4,5 MB)

let cached;
const secret = () => {
  if (!process.env.R2_SECRET_ACCESS_KEY) throw new Error("Falta R2_SECRET_ACCESS_KEY");
  return (cached ??= Buffer.from(hkdfSync("sha256", process.env.R2_SECRET_ACCESS_KEY, "", "fasttools-webhooks", 32)));
};
const hash = (kind, v) => createHmac("sha256", secret()).update(`${kind}:${v}`).digest("base64url");

function seal(data) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function open(buf) {
  if (!buf) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", secret(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

const isId = (id) => /^[\w-]{24}$/.test(id || "");
const isEvent = (id) => /^\d{13}-[\w-]{8}$/.test(id || "");
const base = (id) => `webhooks/datos/${hash("hook", id)}/`;
const eventsPrefix = (id) => `${base(id)}envios/`;
const ownerPrefix = (uid) => `webhooks/cuentas/${hash("uid", uid)}/`;
const write = (key, data) => putBuffer(key, seal(data), "application/octet-stream");
const publicHook = ({ id, name, status, created }) => ({ id, name, status, created });

export const getHook = async (id) => (isId(id) ? open(await getOrNull(`${base(id)}config`)) : null);

// Solo si es de esa cuenta
export async function getOwnHook(uid, id) {
  const hook = await getHook(id);
  return hook?.uid === uid ? hook : null;
}

export async function listHooks(uid) {
  const keys = await listKeys(ownerPrefix(uid));
  const hooks = await Promise.all(keys.map(({ key }) => getOwnHook(uid, key.split("/").pop())));
  return hooks.filter(Boolean).sort((a, b) => a.created - b.created).map(publicHook);
}

const cleanName = (v) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 60);

// null = ya tiene el máximo
export async function createHook(uid, name) {
  if ((await listHooks(uid)).length >= MAX_HOOKS) return null;
  const hook = { id: randomBytes(18).toString("base64url"), uid, name: cleanName(name) || "Sin nombre", status: 200, created: Date.now() };
  await write(`${base(hook.id)}config`, hook);
  await putBuffer(`${ownerPrefix(uid)}${hook.id}`, Buffer.from("1"), "text/plain");
  return publicHook(hook);
}

export async function updateHook(hook, { name, status }) {
  const next = { ...hook, ...(cleanName(name) && { name: cleanName(name) }), ...(REPLIES.includes(status) && { status }) };
  await write(`${base(hook.id)}config`, next);
  return publicHook(next);
}

export async function deleteHook(hook) {
  await deletePrefix(base(hook.id));
  await deleteKey(`${ownerPrefix(hook.uid)}${hook.id}`);
}
export const clearEvents = (hook) => deletePrefix(eventsPrefix(hook.id));
export const deleteEvent = (hook, event) => (isEvent(event) ? deleteKey(`${eventsPrefix(hook.id)}${event}`) : null);

// El nombre lleva la fecha: orden alfabético = del más antiguo al más nuevo
const timeOf = (key) => Number(key.split("/").pop().slice(0, 13));

// Quita lo caducado y lo que pasa del máximo; devuelve lo que queda
async function prune(id, room = 0) {
  const keys = await listKeys(eventsPrefix(id));
  const limit = Date.now() - DAYS * 86400000;
  const extra = keys.length - (MAX_EVENTS - room);
  const gone = keys.filter((k, i) => i < extra || timeOf(k.key) < limit);
  await Promise.all(gone.map((k) => deleteKey(k.key)));
  return keys.filter((k) => !gone.includes(k));
}

export async function saveEvent(hook, data) {
  await prune(hook.id, 1);
  const id = `${Date.now()}-${randomBytes(6).toString("base64url")}`;
  await write(`${eventsPrefix(hook.id)}${id}`, { ...data, id, time: Date.now() });
  return id;
}

// Envíos posteriores a `after`, del más antiguo al más nuevo. `ids` = todos los que siguen guardados
export async function readEvents(hook, after) {
  const keys = await prune(hook.id);
  const idOf = (k) => k.key.split("/").pop();
  const pending = isEvent(after) ? keys.filter((k) => idOf(k) > after) : keys;
  let bytes = 0;
  const page = pending.filter((k, i) => (bytes += k.size) <= PAGE_BYTES || i === 0);
  const events = await Promise.all(page.map(async (k) => open(await getOrNull(k.key))));
  return { ids: keys.map(idOf), events: events.filter(Boolean), more: page.length < pending.length };
}
