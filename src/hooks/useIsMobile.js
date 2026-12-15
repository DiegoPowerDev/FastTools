"use client";
import { useEffect, useState } from "react";

// Móvil = por debajo del breakpoint `md` de Tailwind (768px).
export const MOBILE_QUERY = "(max-width: 767px)";

// Detecta móvil con matchMedia: solo notifica al cruzar el umbral, no en cada
// píxel de redimensionado. El valor inicial se lee al momento en el cliente
// para no montar primero la versión de escritorio (p. ej. el video de fondo).
export function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isMobile;
}
