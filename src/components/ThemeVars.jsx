"use client";
import { useEffect } from "react";

// Publica el tema activo como variables CSS (--ft-theme, --ft-text) para que
// los estilos globales (bordes HUD, brillos, scrollbars, focus) sigan al tema.
export default function ThemeVars({ theme, textTheme }) {
  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.style.setProperty("--ft-theme", theme);
    if (textTheme) root.style.setProperty("--ft-text", textTheme);
  }, [theme, textTheme]);

  return null;
}
