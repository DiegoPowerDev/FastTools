"use client";
import { useEffect } from "react";
import { buildPalette, paletteVars } from "@/lib/palette";

// Publica la paleta del tema como variables CSS para que los estilos globales
// y los componentes sigan al tema:
//   --ft-theme (fondo) · --ft-text / --ft-accent (acento) · --ft-accent-2 (acento secundario)
//   --ft-ink (texto de lectura) · --ft-muted · --ft-tint · --ft-line · --ft-ok / --ft-warn / --ft-danger
export default function ThemeVars({ theme, textTheme, accent2Theme, inkTheme }) {
  useEffect(() => {
    const root = document.documentElement;
    const vars = paletteVars(buildPalette({ theme, textTheme, accent2Theme, inkTheme }));
    for (const [k, v] of Object.entries(vars)) {
      if (v == null) root.style.removeProperty(k);
      else root.style.setProperty(k, v);
    }
  }, [theme, textTheme, accent2Theme, inkTheme]);

  return null;
}
