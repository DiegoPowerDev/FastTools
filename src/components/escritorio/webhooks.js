// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { authFetch } from "@/lib/authFetch";
import { API_URL } from "./puenteCuenta";
export const urlDe = (h) => `${API_URL}/api/hooks/${h.id}`;
async function pedirApi(ruta, method = "GET", datos) {
    let r;
    try {
        r = await authFetch(`/api/webhooks${ruta}`, { method, ...(datos !== undefined && { body: JSON.stringify(datos), headers: { "Content-Type": "application/json" } }) });
    }
    catch {
        throw new Error("Sin conexión con FastTools");
    }
    const j = (await r.json().catch(() => null));
    if (r.ok && j)
        return j;
    if (r.status === 404 && !j)
        throw new Error("La web publicada de FastTools todavía no tiene los webhooks. Publica la última versión y vuelve a intentarlo");
    throw new Error(j?.error ?? `FastTools respondió con un error (${r.status})`);
}
export const api = {
    lista: () => pedirApi(""),
    crear: (name) => pedirApi("", "POST", { name }).then((r) => r.hook),
    cambiar: (id, p) => pedirApi(`/${id}`, "PATCH", p).then((r) => r.hook),
    borrar: (id) => pedirApi(`/${id}`, "DELETE"),
    envios: (id, desde = "") => pedirApi(`/${id}${desde && `?after=${desde}`}`),
    borrarEnvio: (id, envio) => pedirApi(`/${id}?event=${envio}`, "DELETE"),
};
export const cabecera = (e, k) => e.headers.find(([h]) => h.toLowerCase() === k)?.[1] ?? "";
export const esFormulario = (e) => cabecera(e, "content-type").includes("x-www-form-urlencoded");
/** El cuerpo como JSON: tal cual o convertido desde un formulario. null = no se puede */
export function cuerpoJson(e) {
    if (e.binary)
        return null;
    if (esFormulario(e)) {
        const o = new Map();
        for (const [k, v] of new URLSearchParams(e.body)) {
            const a = o.get(k);
            o.set(k, a === undefined ? v : [a, v].flat());
        }
        return JSON.stringify(Object.fromEntries(o), null, 2);
    }
    return /^\s*[[{]/.test(e.body) ? e.body : null;
}
// Las pone quien envía cada vez: repetirlas rompería la petición
const PROPIAS = new Set(["host", "content-length", "accept-encoding", "connection", "transfer-encoding", "expect"]);
export const cabecerasUtiles = (e) => e.headers.filter(([k]) => !PROPIAS.has(k.toLowerCase()));
/** Destino con los parámetros del envío original */
export function conParametros(url, e) {
    if (!e.query.length)
        return url;
    return url + (url.includes("?") ? "&" : "?") + new URLSearchParams(e.query);
}
export function comoCurl(e, url) {
    const q = (s) => `'${s.replace(/'/g, "'\\''")}'`;
    return [`curl -X ${e.method} ${q(conParametros(url, e))}`, ...cabecerasUtiles(e).map(([k, v]) => `-H ${q(`${k}: ${v}`)}`), ...(e.body && !e.binary ? [`--data-raw ${q(e.body)}`] : [])].join(" \\\n  ");
}
