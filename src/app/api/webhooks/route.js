// Direcciones de webhooks de la cuenta: ver y crear (las usa la app de escritorio)
import { requireUser } from "@/lib/serverAuth";
import { createHook, listHooks, MAX_HOOKS } from "@/lib/webhooks";

export const runtime = "nodejs";

export async function GET(req) {
  const { uid, error } = await requireUser(req);
  if (error) return error;
  try {
    return Response.json({ hooks: await listHooks(uid), max: MAX_HOOKS });
  } catch (e) {
    console.error("Webhooks:", e);
    return Response.json({ error: "No se pudieron leer tus direcciones" }, { status: 500 });
  }
}

export async function POST(req) {
  const { uid, error } = await requireUser(req);
  if (error) return error;
  try {
    const { name } = await req.json().catch(() => ({}));
    const hook = await createHook(uid, name);
    if (!hook) return Response.json({ error: `Puedes tener ${MAX_HOOKS} direcciones: elimina una para crear otra` }, { status: 409 });
    return Response.json({ hook }, { status: 201 });
  } catch (e) {
    console.error("Webhooks:", e);
    return Response.json({ error: "No se pudo crear la dirección" }, { status: 500 });
  }
}
