"use client";
import { useEffect } from "react";

// Modo descanso: tras `minutes` sin actividad oculta las tarjetas (todo lo
// marcado con .ft-restable) y deja solo el fondo de pantalla. Cualquier
// movimiento, tecla o toque las devuelve. No re-renderiza nada: solo cambia
// un atributo en <html> y el CSS hace el fundido (opacity).
const EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];

export default function RestMode({ minutes }) {
  useEffect(() => {
    const root = document.documentElement;
    const ms = Number(minutes) * 60 * 1000;
    if (!ms || ms < 0) {
      root.removeAttribute("data-ft-rest");
      return;
    }
    let timer = null;
    let last = 0;
    const sleep = () => {
      // No descansar con un diálogo abierto o mientras se escribe
      const active = document.activeElement;
      const typing = active && /INPUT|TEXTAREA|SELECT/.test(active.tagName);
      if (document.querySelector('[role="dialog"]') || typing) return arm();
      root.setAttribute("data-ft-rest", "");
    };
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(sleep, ms);
    };
    const wake = () => {
      if (root.hasAttribute("data-ft-rest")) root.removeAttribute("data-ft-rest");
      const now = Date.now();
      if (now - last < 500) return; // pointermove dispara mucho: rearmar como máximo 2 veces/s
      last = now;
      arm();
    };
    EVENTS.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    arm();
    return () => {
      clearTimeout(timer);
      EVENTS.forEach((e) => window.removeEventListener(e, wake));
      root.removeAttribute("data-ft-rest");
    };
  }, [minutes]);
  return null;
}

export const REST_OPTIONS = [
  { value: 0, label: "Apagado" },
  { value: 1, label: "1 min" },
  { value: 3, label: "3 min" },
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 30, label: "30 min" },
];

// Selector para el menú de configuración (ambos modos)
export function RestModeSetting({ value, onChange, theme, textTheme }) {
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="ft-section-label w-full !mb-0">Modo descanso</div>
      <p className="text-xs opacity-60">
        Tras un rato sin usar el ratón o el teclado se ocultan las tarjetas y solo queda el fondo.
      </p>
      <div className="flex flex-wrap gap-1">
        {REST_OPTIONS.map((o) => {
          const active = (Number(value) || 0) === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(o.value)}
              style={
                active
                  ? { backgroundColor: textTheme, color: theme }
                  : { color: textTheme, outline: `1px solid ${textTheme}40` }
              }
              className="rounded-[3px] px-2 py-1 font-mono text-xs font-bold uppercase"
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
