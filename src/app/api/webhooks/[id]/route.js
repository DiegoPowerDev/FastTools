// Una dirección de la cuenta: leer sus envíos, cambiarla o borrar
import { requireUser } from "@/lib/serverAuth";
import { clearEvents, deleteEvent, deleteHook, getOwnHook, readEvents, updateHook } from "@/lib/webhooks";

export const runtime = "nodejs";

const withHook = (action) => async (req, { params }) => {
  const { uid, error } = await requireUser(req);
  if (error) return error;
  try {
    const hook = await getOwnHook(uid, (await params).id);
    if (!hook) return Response.json({ error: "Esta dirección no existe o se eliminó" }, { status: 404 });
    return Response.json(await action(hook, req, new URL(req.url).searchParams));
  } catch (e) {
    console.error("Webhooks:", e);
    return Response.json({ error: "No se pudo completar la operación" }, { status: 500 });
  }
};

// ?after=<id>: solo los envíos posteriores
export const GET = withHook((hook, _req, query) => readEvents(hook, query.get("after")));

export const PATCH = withHook(async (hook, req) => ({ hook: await updateHook(hook, await req.json().catch(() => ({}))) }));

// ?event=<id> borra un envío, ?event=all todos; sin nada, la dirección entera
export const DELETE = withHook(async (hook, _req, query) => {
  const event = query.get("event");
  if (event === "all") await clearEvents(hook);
  else if (event) await deleteEvent(hook, event);
  else await deleteHook(hook);
  return { ok: true };
});
