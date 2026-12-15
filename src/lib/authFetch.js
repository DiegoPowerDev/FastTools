import { auth } from "@/firebase/config";

// fetch que adjunta el token de sesión de Firebase para que las rutas
// /api puedan comprobar quién hace la petición.
export async function authFetch(url, options = {}) {
  const token = await auth.currentUser?.getIdToken();
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...options, headers });
}
