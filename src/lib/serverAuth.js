import { createRemoteJWKSet, jwtVerify } from "jose";

// Verifica el ID token de Firebase Auth con las claves públicas de Google.
// No necesita credenciales de servicio: solo el ID del proyecto.
const JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

async function getUidFromRequest(req) {
  const header = req.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  try {
    const { payload } = await jwtVerify(header.slice(7), JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

// Exige un usuario autenticado y, si se indica, que sea el dueño del uid.
// Devuelve { uid } o { error: Response }.
export async function requireUser(req, expectedUid) {
  const uid = await getUidFromRequest(req);
  if (!uid) {
    return { error: Response.json({ error: "No autorizado" }, { status: 401 }) };
  }
  if (expectedUid !== undefined && expectedUid !== uid) {
    return { error: Response.json({ error: "Acceso denegado" }, { status: 403 }) };
  }
  return { uid };
}
