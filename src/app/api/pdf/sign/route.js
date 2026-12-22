import { requireUser } from "@/lib/serverAuth";
import { presignPut } from "@/lib/r2";

const CONTENT_TYPE = "application/octet-stream";

// Firma una subida directa a R2 para archivos grandes (Vercel no acepta
// cuerpos de más de ~4,5 MB). /api/pdf lo lee de R2 y lo borra al terminar.
export async function POST(req) {
  try {
    const { uid } = await req.json();
    if (!uid) return Response.json({ error: "Falta el uid" }, { status: 400 });
    const { error: authError } = await requireUser(req, uid);
    if (authError) return authError;

    const key = `fasttools/${uid}/pdf/in-${crypto.randomUUID()}`;
    const uploadUrl = await presignPut(key, CONTENT_TYPE);
    return Response.json({ uploadUrl, key, contentType: CONTENT_TYPE });
  } catch (error) {
    console.error("Firma PDF:", error?.message || error);
    return Response.json({ error: "No se pudo preparar la subida" }, { status: 500 });
  }
}
