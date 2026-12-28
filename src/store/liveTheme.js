// Tema adaptativo al fondo: los colores calculados del fondo se aplican al
// estado (así toda la interfaz los usa), pero NUNCA se guardan. Mientras está
// activo, el tema elegido por el usuario queda aparte en _themeBase y es lo que
// se escribe en Firestore, en localStorage y en las copias de seguridad.

export const THEME_KEYS = ["theme", "textTheme", "accent2Theme", "inkTheme"];
export const DEFAULT_ADAPTIVE = { mode: "off", style: "fondo" }; // mode: off | change | live
export const ADAPTIVE_MODES = ["off", "change", "live"];

/** Valor que se persiste de un campo (el tema del usuario, no el adaptado) */
export const persistedValue = (state, key) => (state._themeBase && THEME_KEYS.includes(key) ? state._themeBase[key] : state[key]);

const pickTheme = (s) => Object.fromEntries(THEME_KEYS.map((k) => [k, s[k]]));

/**
 * Un cambio de tema hecho a mano: si el adaptativo estaba activo, se queda
 * lo que se ve, se desactiva y se aplica el cambio encima.
 */
export function manualTheme(state, partial) {
  if (!state._themeBase) return partial;
  return { ...pickTheme(state), ...partial, _themeBase: null, adaptiveTheme: { ...(state.adaptiveTheme || DEFAULT_ADAPTIVE), mode: "off" } };
}

/**
 * Aplica (o quita, con null) el tema calculado del fondo, sin guardarlo.
 * @param {(p: object) => void} set
 */
export function applyLiveTheme(set, get, palette) {
  const s = get();
  if (!palette) {
    if (s._themeBase) set({ ...s._themeBase, _themeBase: null });
    return;
  }
  set({
    _themeBase: s._themeBase || pickTheme(s),
    theme: palette.theme,
    textTheme: palette.text,
    accent2Theme: palette.accent2,
    inkTheme: palette.ink || "",
  });
}

export const normalizeAdaptive = (v) => ({
  mode: ADAPTIVE_MODES.includes(v?.mode) ? v.mode : "off",
  style: ["fondo", "intenso", "invertido"].includes(v?.style) ? v.style : "fondo",
});
