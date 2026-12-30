"use client";
// Vista ampliada (modo foco): una herramienta ocupa todo el espacio del panel
// y las demás activas se ocultan (siguen montadas, no pierden su estado).
// Solo escritorio. Es una preferencia de pantalla, no un dato de la cuenta:
// se guarda en este navegador.
import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "ft-expanded";
// Herramientas que tienen vista ampliada
export const EXPANDABLE = new Set(["studio", "videoTrimmer", "apiTester", "notes", "colors", "gradients", "pdf", "conversor", "bgremove", "editor", "currency", "webanalyzer", "qr", "voice", "datos", "contacts", "webhooks"]);

const store = (v) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
};

// Salir de la vista ampliada desde fuera (p. ej. al abrir otra herramienta)
const COLLAPSE = "ft-collapse";
export const collapseTools = () => window.dispatchEvent(new Event(COLLAPSE));

/**
 * Herramienta ampliada, solo si está activa. Si se desactiva estando
 * ampliada, se olvida: al volver a abrirla aparece en su tamaño normal.
 * @param {{label: string}[]} toolbarArea herramientas activas
 * @returns {[string|null, (label: string) => void]} herramienta ampliada y alternar
 */
export function useExpandedTools(toolbarArea = []) {
  const [expanded, setExpanded] = useState(null);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "null");
      const list = Array.isArray(v) ? v : [v];
      setExpanded(list.find((x) => typeof x === "string" && EXPANDABLE.has(x)) ?? null);
    } catch {}
  }, []);
  useEffect(() => {
    const collapse = () => {
      setExpanded(null);
      store(null);
    };
    window.addEventListener(COLLAPSE, collapse);
    return () => window.removeEventListener(COLLAPSE, collapse);
  }, []);
  const toggle = useCallback((label) => {
    setExpanded((prev) => {
      const next = prev === label ? null : label;
      store(next);
      return next;
    });
  }, []);

  const focus = expanded && toolbarArea.some((t) => t.label === expanded) ? expanded : null;
  const shown = useRef(null);
  useEffect(() => {
    if (shown.current && !focus && expanded === shown.current) {
      setExpanded(null);
      store(null);
    }
    shown.current = focus;
  }, [focus, expanded]);

  // Esc sale de la vista ampliada (si no hay un diálogo o menú abierto)
  useEffect(() => {
    if (!focus) return;
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]')) return;
      if (document.fullscreenElement || document.pictureInPictureElement) return;
      // Una herramienta con cambios sin guardar (p. ej. una nota) no se cierra
      if (document.querySelector("[data-ft-unsaved]")) return;
      setExpanded(null);
      store(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);
  return [focus, toggle];
}

/**
 * Alto para que la tarjeta llegue justo al borde inferior de la ventana.
 * Se recalcula al cambiar el tamaño de la ventana, cuando cambia lo que hay
 * encima de la tarjeta y cada vez que cambia `trigger` (p. ej. al mostrar u
 * ocultar el header), también tras sus animaciones.
 * La tarjeta se busca por su id (no por ref: AnimatePresence en modo
 * "popLayout" no actualiza la ref de una tarjeta ya montada).
 * @param {string|null} focusId id del elemento de la tarjeta ampliada (null = ninguna)
 */
export function useFillHeight(focusId, trigger) {
  const kickRef = useRef(() => {});
  const [height, setHeight] = useState(null);
  useEffect(() => {
    if (!focusId) return setHeight(null);
    const getEl = () => document.getElementById(focusId);
    // La zona de tarjetas puede estar centrada en la página: al crecer la
    // tarjeta sube un poco, así que se repite unos cuadros hasta estabilizarse.
    let raf = 0;
    const measure = (tries = 8) => {
      cancelAnimationFrame(raf);
      const el = getEl();
      if (!el) return;
      if (window.innerWidth < 768) {
        el.style.height = "";
        return setHeight(null);
      }
      // offsetTop ignora los transform de las animaciones de reacomodo
      let top = 0;
      for (let n = el; n; n = n.offsetParent) top += n.offsetTop;
      const next = Math.max(400, Math.round(window.innerHeight - top - 16));
      if (Math.abs(next - el.offsetHeight) > 1) {
        el.style.height = `${next}px`;
        setHeight(next);
        if (tries > 0) raf = requestAnimationFrame(() => measure(tries - 1));
      }
    };
    // Medir ya y otra vez cuando terminan las animaciones de reacomodo
    const timers = new Set();
    const later = (ms) => {
      const id = setTimeout(() => {
        timers.delete(id);
        measure();
      }, ms);
      timers.add(id);
    };
    let t = 0;
    const settle = () => {
      measure();
      clearTimeout(t);
      t = setTimeout(() => measure(), 500);
    };
    kickRef.current = () => {
      requestAnimationFrame(() => measure());
      [150, 400, 800].forEach(later);
    };
    // Vigila lo que hay encima de la tarjeta: sus tamaños y si aparece o
    // desaparece algo
    const ro = new ResizeObserver(settle);
    const mo = new MutationObserver(() => {
      watch();
      settle();
    });
    const watch = () => {
      ro.disconnect();
      mo.disconnect();
      for (let n = getEl(); n && n !== document.documentElement; n = n.parentElement) {
        if (n.parentElement) mo.observe(n.parentElement, { childList: true });
        for (let sib = n.previousElementSibling; sib; sib = sib.previousElementSibling) ro.observe(sib);
      }
    };
    watch();
    settle();
    kickRef.current();
    window.addEventListener("resize", settle);
    return () => {
      clearTimeout(t);
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", settle);
      kickRef.current = () => {};
      // Sin modo foco la tarjeta vuelve a su alto normal
      const el = getEl();
      if (el) el.style.height = "";
    };
  }, [focusId]);
  // Cambios conocidos de lo que hay encima (header): medir tras animar
  useEffect(() => {
    kickRef.current();
  }, [trigger]);
  return height;
}
