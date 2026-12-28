"use client";
// Tema adaptativo al fondo.
//   - «Al cambiar el fondo»: al poner otra imagen o video (o al rotar el
//     fondo) se calcula un tema con sus colores y se aplica.
//   - «En vivo» (video): se analizan una sola vez hasta 16 fotogramas repartidos por
//     el video (queda en caché) y, mientras se reproduce, solo se lee el tiempo
//     actual para cambiar de paleta cuando cambia la escena, con una
//     transición gradual de 1,2 s de toda la interfaz. No se leen píxeles
//     del video que se ve ni se re-renderiza continuamente: como mucho un
//     cambio cada 2,5 s y solo si la paleta cambia de forma visible.
// Los colores se aplican sin guardarse (src/store/liveTheme.js).
import { useEffect } from "react";
import toast from "react-hot-toast";
import { kmeans, sampleCurrentBackground, sampleVideoFrame, sampleVideoFrames, seededRandom } from "@/lib/imagePalette";
import { isHex, isPalette, mixPalette, paletteDistance, pickThemeStyle, themesFromClusters } from "@/lib/palette";

const CACHE_KEY = "ft-adaptive-v2"; // preferencia del navegador, no dato de la cuenta
const CACHE_MAX = 24;
const MIN_GAP_MS = 2500;
const MIN_CHANGE = 0.06;
// Transición gradual de TODA la interfaz: la paleta se mezcla en ~12 pasos por
// segundo durante 1,2 s (cada paso re-renderiza la app una vez). Si los pasos
// llegan tarde (el render no cabe en el intervalo: equipo lento), el cambio se
// completa de golpe y las siguientes transiciones también.
const FADE_MS = 1200;
const FADE_FPS = 12;
const STEP_MS = 1000 / FADE_FPS;
const LATE_MS = 60;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// La paleta que se ve ahora (la publica ThemeVars en la raíz)
const shownPalette = () => {
  const st = document.documentElement.style;
  const [theme, text, accent2] = ["--ft-theme", "--ft-text", "--ft-accent-2"].map((k) => st.getPropertyValue(k).trim());
  return isHex(theme) && isHex(text) && isHex(accent2) ? { theme, text, accent2, ink: "" } : null;
};

const readCache = (key) => {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
    const track = all.find((e) => e[0] === key)?.[1];
    // Una pista con algún color inválido se descarta y se vuelve a analizar
    return Array.isArray(track) && track.length && track.every((k) => Number.isFinite(k?.t) && isPalette(k.p)) ? track : null;
  } catch {
    return null;
  }
};
const writeCache = (key, track) => {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]").filter((e) => e[0] !== key);
    all.unshift([key, track]);
    localStorage.setItem(CACHE_KEY, JSON.stringify(all.slice(0, CACHE_MAX)));
    localStorage.removeItem("ft-adaptive-v1"); // caché anterior (solo colores calculados)
  } catch {}
};

const paletteOf = (pixels, style) => {
  if (!pixels?.length) return null;
  const t = pickThemeStyle(themesFromClusters(kmeans(pixels, 8, seededRandom(pixels.length))), style);
  const p = t && { theme: t.theme, text: t.text, accent2: t.accent2 || t.text, ink: t.ink || "" };
  return isPalette(p) ? p : null;
};

const currentBg = () => [...document.querySelectorAll("[data-ft-bg]")].find((e) => e.getClientRects().length && (e.currentSrc || e.src));

/**
 * @param {{ mode: "off" | "change" | "live", style: "fondo" | "intenso" | "invertido" }} adaptive
 * @param {(palette: object | null) => void} apply
 */
export function useAdaptiveTheme(adaptive, apply) {
  const mode = adaptive?.mode || "off";
  const style = adaptive?.style || "fondo";

  useEffect(() => {
    if (mode === "off" || !apply) return;
    let alive = true;
    let src = null;
    let ctrl = null;
    let follow = null;
    let debounce = null;
    let applied = null; // paleta de destino
    let shown = null; // paleta que se ve (intermedia durante una transición)
    let lastApply = 0;
    let fade = null;
    let slowSteps = 0;
    const root = document.documentElement;

    const stopFade = () => {
      clearTimeout(fade);
      fade = null;
      root.style.removeProperty("--ft-fade");
    };
    const show = (p) => {
      if (!isPalette(p)) return;
      shown = p;
      apply(p);
    };
    // De lo que se ve a la paleta nueva, poco a poco
    const animate = (to) => {
      stopFade();
      const from = shown || shownPalette();
      if (!from || slowSteps >= 2 || document.hidden || reducedMotion()) return show(to);
      // Barras y brillos siguen a los pasos sin su retraso propio
      root.style.setProperty("--ft-fade", `${Math.round(STEP_MS)}ms linear`);
      const start = performance.now();
      let due = start;
      const step = () => {
        if (!alive) return;
        const now = performance.now();
        // Retraso respecto a lo programado = lo que tardó el paso anterior
        if (document.hidden) {
          show(to);
          return stopFade();
        }
        if (now - due > LATE_MS) slowSteps++;
        const t = Math.min(1, (now - start) / FADE_MS);
        if (t >= 1 || slowSteps >= 2) {
          show(to);
          return stopFade();
        }
        show(mixPalette(from, to, ease(t)));
        due = performance.now() + STEP_MS;
        fade = setTimeout(step, STEP_MS);
      };
      step();
    };

    const choose = (p, force = false) => {
      if (!p || !alive) return;
      if (!force && paletteDistance(p, applied) < MIN_CHANGE) return;
      applied = p;
      lastApply = performance.now();
      animate(p);
    };

    const analyze = async () => {
      const el = currentBg();
      if (!el) return;
      const next = el.currentSrc || el.src;
      if (!next || next === src) return;
      src = next;
      ctrl?.abort();
      clearInterval(follow);
      const controller = new AbortController();
      ctrl = controller;
      const isVideo = el.tagName === "VIDEO";
      const live = isVideo && mode === "live";
      const key = `${next}|${style}|${live ? "live" : "once"}`;
      try {
        let track = readCache(key);
        if (!track) {
          if (live) {
            track = [];
            await sampleVideoFrames(
              next,
              16,
              (px, t) => {
                const p = paletteOf(px, style);
                if (!p) return;
                track.push({ t, p });
                if (track.length === 1) choose(p, true); // el primero, ya
              },
              controller.signal,
            );
          } else {
            const p = paletteOf(isVideo ? await sampleVideoFrame(next, 1) : await sampleCurrentBackground(), style);
            track = p ? [{ t: 0, p }] : [];
          }
          if (controller.signal.aborted || !alive) return;
          if (track.length) writeCache(key, track);
        }
        if (!track.length || controller.signal.aborted) return;
        if (!live || track.length === 1) return choose(track[0].p, true);

        // Seguir al video: la paleta del fotograma analizado más cercano por
        // detrás, mirando medio cambio por delante para que la transición
        // termine justo cuando llega la escena
        const tick = () => {
          const v = currentBg();
          if (!v || v.tagName !== "VIDEO" || v.paused) return;
          if (performance.now() - lastApply < MIN_GAP_MS) return;
          const at = v.currentTime + FADE_MS / 2000;
          let cur = track[0];
          for (const k of track) if (k.t <= at) cur = k;
          choose(cur.p);
        };
        choose(track[0].p, true);
        follow = setInterval(tick, 300);
      } catch (e) {
        if (controller.signal.aborted || !alive) return;
        toast.error(`Tema adaptativo: ${e?.message || "no se pudo leer el fondo"}`, { id: "ft-adaptive" });
      }
    };

    analyze();
    // El fondo cambia (otra imagen o video, rotación, escritorio ↔ móvil)
    const schedule = () => {
      clearTimeout(debounce);
      debounce = setTimeout(analyze, 400);
    };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "srcset"] });
    window.addEventListener("resize", schedule);

    return () => {
      alive = false;
      stopFade();
      ctrl?.abort();
      clearInterval(follow);
      clearTimeout(debounce);
      mo.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [mode, style, apply]);
}
