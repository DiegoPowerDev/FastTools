"use client";
// Parte de Webhooks que depende de la cuenta (la herramienta solo existe con sesión iniciada).
import { auth } from "@/firebase/config";
import { collapseTools } from "@/hooks/useExpandedTools";
import { fireStore } from "@/store/fireStore";

export const API_URL = typeof window === "undefined" ? "" : window.location.origin;
export const useAccount = () => ({ user: auth.currentUser, ready: true });
export const LoginForm = () => <p className="ft-alert tone-warn text-sm">Inicia sesión para usar los webhooks.</p>;

export const Loading = ({ text }) => (
  <p role="status" className="grid h-full place-items-center text-sm text-ft-muted">
    {text}
  </p>
);

// Activa la herramienta si hace falta, sale de la vista ampliada y va hasta ella
export function abrirHerramienta(label) {
  const { headerArea, moveButton } = fireStore.getState();
  const oculta = headerArea.find((b) => b.label === label);
  if (oculta) moveButton(oculta.id, "headerArea", "toolbarArea");
  collapseTools();
  setTimeout(() => document.getElementById(`ft-tool-${label}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 400);
}

const LOCAL = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i;

// A direcciones de internet, por /api/proxy (sin CORS). A la propia web y a este equipo, directo:
// el servidor no llega a localhost
export async function pedir({ url, method = "GET", headers = {}, body }) {
  if (!/^https?:\/\//i.test(url)) return { error: "La URL debe empezar por http:// o https://" };
  const local = LOCAL.test(url);
  try {
    if (local || url.startsWith(`${API_URL}/`)) {
      const h = new Headers();
      // El navegador reserva algunas cabeceras: las que no deje poner se omiten
      for (const [k, v] of Object.entries(headers)) {
        try {
          h.set(k, v);
        } catch {}
      }
      if (body && typeof body !== "string") h.set("Content-Type", "application/json");
      const inicio = performance.now();
      const r = await fetch(url, { method, headers: h, ...(body && method !== "GET" && method !== "HEAD" && { body: typeof body === "string" ? body : JSON.stringify(body) }) });
      return { status: r.status, ms: Math.round(performance.now() - inicio) };
    }
    const r = await fetch("/api/proxy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, method, headers, body }) });
    return await r.json();
  } catch {
    return { error: local ? "Tu servidor local no respondió o no admite CORS. La app de escritorio no tiene ese límite" : "No se pudo completar la petición" };
  }
}
