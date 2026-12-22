"use client";
// Visor con zoom (rueda / botones) y desplazamiento (arrastrar) para revisar
// bordes y detalles. El contenido se dibuja a su tamaño natural (width×height).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconMinus, IconPlus } from "@tabler/icons-react";

const MAX = 16;

export default function ZoomView({ width, height, pan = true, textTheme, children, overlay, className = "" }) {
  const box = useRef(null);
  const [view, setView] = useState({ s: 1, x: 0, y: 0, fit: true });
  const drag = useRef(null);

  const fitScale = useCallback(() => {
    const el = box.current;
    if (!el || !width || !height) return 1;
    return Math.min(1, (el.clientWidth - 16) / width, (el.clientHeight - 16) / height);
  }, [width, height]);

  const center = useCallback(
    (s) => {
      const el = box.current;
      return { s, x: (el.clientWidth - width * s) / 2, y: (el.clientHeight - height * s) / 2 };
    },
    [width, height],
  );

  // Encajar al cambiar de imagen o de tamaño del visor
  useLayoutEffect(() => {
    if (!box.current) return;
    setView({ ...center(fitScale()), fit: true });
    const ro = new ResizeObserver(() => setView((v) => (v.fit ? { ...center(fitScale()), fit: true } : v)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [center, fitScale]);

  const zoomAt = useCallback((factor, cx, cy) => {
    setView((v) => {
      const min = Math.min(fitScale(), 1) / 2;
      const s = Math.min(MAX, Math.max(min, v.s * factor));
      const k = s / v.s;
      return { s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, fit: false };
    });
  }, [fitScale]);

  // Rueda: zoom hacia el cursor (listener no pasivo para evitar el scroll)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onPointerDown = (e) => {
    // Con herramientas activas (clic sobre la imagen) solo se arrastra con el botón central
    if (!pan && e.button !== 1) return;
    if (e.button === 2) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy, fit: false }));
  };
  const onPointerUp = () => (drag.current = null);

  const btn = { color: textTheme, outline: `1px solid ${textTheme}40` };
  const mid = () => [box.current.clientWidth / 2, box.current.clientHeight / 2];

  return (
    <div className={`relative min-h-0 overflow-hidden rounded-[4px] bg-black/50 ${className}`}>
      <div
        ref={box}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          if (!pan) return;
          const r = box.current.getBoundingClientRect();
          if (view.s < 1) zoomAt(1 / view.s, e.clientX - r.left, e.clientY - r.top);
          else setView({ ...center(fitScale()), fit: true });
        }}
        className={`absolute inset-0 touch-none ${pan ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        <div
          style={{
            width,
            height,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
            transformOrigin: "0 0",
            imageRendering: view.s > 2 ? "pixelated" : undefined,
          }}
          className="absolute left-0 top-0 will-change-transform"
        >
          {children}
        </div>
      </div>
      {overlay}
      <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-[4px] bg-black/80 p-1 font-mono text-[11px]" style={{ color: textTheme }}>
        <button type="button" aria-label="Alejar" onClick={() => zoomAt(1 / 1.5, ...mid())} style={btn} className="rounded-[3px] p-1">
          <IconMinus size={12} />
        </button>
        <span className="w-12 text-center tabular-nums">{Math.round(view.s * 100)}%</span>
        <button type="button" aria-label="Acercar" onClick={() => zoomAt(1.5, ...mid())} style={btn} className="rounded-[3px] p-1">
          <IconPlus size={12} />
        </button>
        <button type="button" onClick={() => setView({ ...center(fitScale()), fit: true })} style={btn} className="rounded-[3px] px-1.5 py-0.5">
          Ajustar
        </button>
        <button type="button" onClick={() => setView({ ...center(1), fit: false })} style={btn} className="rounded-[3px] px-1.5 py-0.5">
          1:1
        </button>
      </div>
    </div>
  );
}

export const CHECKER = {
  backgroundImage: "conic-gradient(#3a3a3a 25%, #222 0 50%, #3a3a3a 0 75%, #222 0)",
  backgroundSize: "16px 16px",
};
