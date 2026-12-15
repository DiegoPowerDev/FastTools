import { safeFetch } from "@/lib/safeUrl";

// Comprueba si los enlaces del usuario siguen respondiendo.
// Solo informa: nunca modifica los enlaces guardados.
export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_URLS = 60;
const TIMEOUT_MS = 8000;
// Respuestas que indican que el sitio existe aunque no deje entrar a un robot
const ALIVE = new Set([401, 402, 403, 405, 406, 429, 451, 999]);

async function probe(url) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (compatible; FastToolsLinkCheck/1.0)",
    Accept: "text/html,*/*;q=0.8",
  };
  try {
    let res = await safeFetch(url, {
      method: "HEAD",
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Algunos servidores no aceptan HEAD: probar con GET
    if (res.status === 405 || res.status === 501 || res.status === 400 || res.status === 403) {
      res = await safeFetch(url, {
        method: "GET",
        headers: { ...headers, Range: "bytes=0-0" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      res.body?.cancel?.().catch(() => {});
    }
    const ok = res.status < 400 || ALIVE.has(res.status);
    return { ok, status: res.status, reason: ok ? null : `HTTP ${res.status}` };
  } catch (err) {
    const msg = String(err?.cause?.code || err?.name || err?.message || "");
    const reason = /ENOTFOUND|EAI_AGAIN/.test(msg)
      ? "El dominio no existe"
      : /Timeout|AbortError/i.test(msg)
        ? "No respondió a tiempo"
        : /ECONNREFUSED/.test(msg)
          ? "Conexión rechazada"
          : /CERT|SSL|TLS/i.test(msg)
            ? "Certificado no válido"
            : err?.message?.startsWith("No se permiten") || err?.message?.startsWith("Solo se permiten") || err?.message === "URL inválida"
              ? err.message
              : "No se pudo conectar";
    return { ok: false, status: 0, reason };
  }
}

export async function POST(req) {
  try {
    const { urls } = await req.json();
    if (!Array.isArray(urls)) {
      return Response.json({ error: "Faltan las URLs" }, { status: 400 });
    }
    const list = [...new Set(urls.filter((u) => typeof u === "string" && u))].slice(0, MAX_URLS);
    const results = {};
    // De 8 en 8 para no saturar
    for (let i = 0; i < list.length; i += 8) {
      const chunk = list.slice(i, i + 8);
      const done = await Promise.all(chunk.map(probe));
      chunk.forEach((u, j) => (results[u] = done[j]));
    }
    return Response.json({ results });
  } catch {
    return Response.json({ error: "No se pudieron comprobar los enlaces" }, { status: 500 });
  }
}
