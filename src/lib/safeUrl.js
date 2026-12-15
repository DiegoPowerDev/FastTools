import { lookup } from "node:dns/promises";
import net from "node:net";

// Evita que las herramientas públicas (proxy, analizador web) se usen para
// alcanzar la red interna del servidor (SSRF). En desarrollo local se permite,
// para poder probar APIs en localhost con el API tester.
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return (
    v6 === "::1" ||
    v6 === "::" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    v6.startsWith("fe80")
  );
}

// Lanza un Error con mensaje legible si la URL no es válida o no es pública.
export async function assertPublicUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("URL inválida");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Solo se permiten URLs http y https");
  }
  if (process.env.NODE_ENV === "development") return url;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true });
  if (addresses.some(({ address }) => isPrivateIp(address))) {
    throw new Error("No se permiten direcciones privadas o locales");
  }
  return url;
}

// fetch que valida la URL inicial y cada redirección (máx. 5 saltos).
export async function safeFetch(rawUrl, options = {}) {
  let url = await assertPublicUrl(rawUrl);
  let opts = { ...options, redirect: "manual" };
  for (let hop = 0; hop <= 5; hop++) {
    const res = await fetch(url, opts);
    const location = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !location) return res;
    url = await assertPublicUrl(new URL(location, url).href);
    // 303 (y 301/302 tras POST) pasan a GET sin cuerpo, como hace el navegador
    if (res.status === 303 || ((res.status === 301 || res.status === 302) && opts.method && opts.method !== "GET")) {
      const { body, ...rest } = opts;
      opts = { ...rest, method: "GET" };
    }
  }
  throw new Error("Demasiadas redirecciones");
}
