"use client";
import { useCallback, useEffect, useRef, useState } from "react";

// Estado de salud de los enlaces, cacheado en este equipo (no en la cuenta).
// Se vuelve a comprobar cada 12 h. Un aviso solo aparece si el enlace da 404/410,
// el dominio no existe, o falla dos comprobaciones seguidas (evita falsos avisos).
const KEY = "ft-link-health";
const STALE_MS = 12 * 60 * 60 * 1000;
const RETRY_MS = 15 * 60 * 1000;

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};
const store = (v) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
};

export const isDown = (h) =>
  !!h && !h.ok && (h.fails >= 2 || h.status === 404 || h.status === 410 || h.reason === "El dominio no existe");

export function useLinkHealth(urls) {
  const [health, setHealth] = useState({});
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  const key = urls.join("\n");

  const check = useCallback(
    async (force = false) => {
      if (busy.current || !urls.length) return;
      const cache = load();
      const now = Date.now();
      const due = urls.filter((u) => {
        const h = cache[u];
        if (force || !h) return true;
        // Si falló una vez, se reintenta pronto para confirmar
        return now - h.at > (h.ok ? STALE_MS : h.fails >= 2 ? STALE_MS : RETRY_MS);
      });
      setHealth(cache);
      if (!due.length) return;
      busy.current = true;
      setChecking(true);
      try {
        const res = await fetch("/api/link-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ urls: due }),
        });
        if (!res.ok) return;
        const { results } = await res.json();
        const next = { ...load() };
        for (const [u, r] of Object.entries(results || {})) {
          const prev = next[u];
          next[u] = { ...r, at: Date.now(), fails: r.ok ? 0 : (prev && !prev.ok ? prev.fails || 1 : 0) + 1 };
        }
        // Olvidar enlaces que ya no existen
        for (const u of Object.keys(next)) if (!urls.includes(u)) delete next[u];
        store(next);
        setHealth(next);
      } catch {
        // Sin red: no se avisa de nada
      } finally {
        busy.current = false;
        setChecking(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );

  useEffect(() => {
    // Esperar un poco para no competir con la carga inicial de la página
    const t = setTimeout(() => check(false), 2500);
    return () => clearTimeout(t);
  }, [check]);

  return { health, checking, recheck: () => check(true) };
}
