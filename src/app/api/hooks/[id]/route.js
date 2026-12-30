// Dirección pública que recibe webhooks: guarda lo que llega para verlo en la app de escritorio.
// Sin sesión a propósito: la protege el id, que no se puede adivinar.
import { getHook, MAX_BYTES, saveEvent } from "@/lib/webhooks";

export const runtime = "nodejs";
export const maxDuration = 15;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
// Lo que añade el servidor de la web, no quien envía
const OWN = /^(x-vercel-|x-forwarded-|x-real-ip$|x-matched-path$|x-invoke-|x-middleware-|forwarded$|connection$|cdn-loop$|cf-)/;

const json = (data, status) => Response.json(data, { status, headers: CORS });

// Lee el cuerpo sin pasar del límite; null = demasiado grande
async function readBody(req) {
  if (Number(req.headers.get("content-length")) > MAX_BYTES) return null;
  if (!req.body) return Buffer.alloc(0);
  const parts = [];
  let size = 0;
  for await (const part of req.body) {
    size += part.length;
    if (size > MAX_BYTES) return null;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function receive(req, { params }) {
  try {
    const { id } = await params;
    const hook = await getHook(id);
    if (!hook) return json({ error: "Esta dirección no existe o se eliminó" }, 404);
    const body = await readBody(req);
    if (!body) return json({ error: `El envío supera ${MAX_BYTES / 1024} KB` }, 413);

    const query = [...new URL(req.url).searchParams];
    let text = null;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(body);
    } catch {
      /* binario: se guarda en base64 */
    }
    const event = await saveEvent(hook, {
      method: req.method,
      query,
      headers: [...req.headers].filter(([k]) => !OWN.test(k)),
      body: text ?? body.toString("base64"),
      ...(text === null && { binary: true }),
      size: body.length,
      replied: hook.status,
    });

    // Meta (WhatsApp, Facebook, Instagram) comprueba la dirección con un GET que hay que devolver tal cual
    const challenge = req.method === "GET" && new URLSearchParams(query).get("hub.challenge");
    if (challenge && hook.status === 200 && /^[\w-]{1,200}$/.test(challenge)) {
      return new Response(challenge, { status: 200, headers: { ...CORS, "Content-Type": "text/plain" } });
    }
    return json(hook.status < 400 ? { ok: true, id: event } : { error: "Error simulado desde FastTools" }, hook.status);
  } catch (error) {
    console.error("Webhook:", error);
    return json({ error: "No se pudo guardar el envío" }, 503);
  }
}

export { receive as GET, receive as POST, receive as PUT, receive as PATCH, receive as DELETE, receive as HEAD };

// Formularios de una landing que envían desde el navegador
export const OPTIONS = (req) =>
  new Response(null, {
    status: 204,
    headers: { ...CORS, "Access-Control-Allow-Headers": req.headers.get("access-control-request-headers") || "*" },
  });
