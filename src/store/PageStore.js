import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

import { useStore } from "zustand";
import { DEFAULT_API_ENV, SLOT_MINIMUMS, extendSlots, retireRecorder } from "@/store/defaults";
import { DEFAULT_ADAPTIVE, THEME_KEYS, applyLiveTheme, manualTheme, normalizeAdaptive } from "@/store/liveTheme";

const arrayMove = (arr, from, to) => {
  const next = [...arr];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
};

export const pageStore = createStore(
  persist(
    (set, get) => ({
      authenticate: false,
      background: "/background.webp",
      mobileBackground: "/background.webp",
      images: [],
      theme: "#000000",
      textTheme: "#b91c1c",
      // Opcionales: vacío = automático (src/lib/palette.js)
      accent2Theme: "",
      inkTheme: "",
      // Tema adaptativo al fondo (src/store/liveTheme.js); _themeBase no se guarda
      adaptiveTheme: DEFAULT_ADAPTIVE,
      _themeBase: null,
      backgroundType: "image",
      lastTaskId: 0,
      displayColors: true,
      displayLinks: true,
      colors: [
        { id: 1, nombre: "tema", color: "b91c1c" },
        { id: 2, nombre: "texto", color: "fafafa" },
        { id: 3, nombre: "", color: "" },
        { id: 4, nombre: "", color: "" },
        { id: 5, nombre: "", color: "" },
        { id: 6, nombre: "", color: "" },
        { id: 7, nombre: "", color: "" },
        { id: 8, nombre: "", color: "" },
        { id: 9, nombre: "", color: "" },
        { id: 10, nombre: "", color: "" },
        { id: 11, nombre: "", color: "" },
        { id: 12, nombre: "", color: "" },
        { id: 13, nombre: "", color: "" },
        { id: 14, nombre: "", color: "" },
        { id: 15, nombre: "", color: "" },
        { id: 16, nombre: "", color: "" },
        { id: 17, nombre: "", color: "" },
        { id: 18, nombre: "", color: "" },
        { id: 19, nombre: "", color: "" },
        { id: 20, nombre: "", color: "" },
        { id: 21, nombre: "", color: "" },
        { id: 22, nombre: "", color: "" },
        { id: 23, nombre: "", color: "" },
        { id: 24, nombre: "", color: "" },
        { id: 25, nombre: "", color: "" },
        { id: 26, nombre: "", color: "" },
        { id: 27, nombre: "", color: "" },
        { id: 28, nombre: "", color: "" },
        { id: 29, nombre: "", color: "" },
        { id: 30, nombre: "", color: "" },
        { id: 31, nombre: "", color: "" },
        { id: 32, nombre: "", color: "" },
        { id: 33, nombre: "", color: "" },
        { id: 34, nombre: "", color: "" },
        { id: 35, nombre: "", color: "" },
        { id: 36, nombre: "", color: "" },
        { id: 37, nombre: "", color: "" },
        { id: 38, nombre: "", color: "" },
        { id: 39, nombre: "", color: "" },
        { id: 40, nombre: "", color: "" },
        { id: 41, nombre: "", color: "" },
        { id: 42, nombre: "", color: "" },
        { id: 43, nombre: "", color: "" },
        { id: 44, nombre: "", color: "" },
        { id: 45, nombre: "", color: "" },
        { id: 46, nombre: "", color: "" },
        { id: 47, nombre: "", color: "" },
        { id: 48, nombre: "", color: "" },
      ],
      links: [
        {
          id: 1,
          nombre: "Fasttools ",
          link: "https://fasttools.vercel.app",
          icono: "https://fasttools.vercel.app/icono.png",
        },
        { id: 2, nombre: "", link: "", icono: "" },
        { id: 3, nombre: "", link: "", icono: "" },
        { id: 4, nombre: "", link: "", icono: "" },
        { id: 5, nombre: "", link: "", icono: "" },
        { id: 6, nombre: "", link: "", icono: "" },
        { id: 7, nombre: "", link: "", icono: "" },
        { id: 8, nombre: "", link: "", icono: "" },
        { id: 9, nombre: "", link: "", icono: "" },
        { id: 10, nombre: "", link: "", icono: "" },
        { id: 11, nombre: "", link: "", icono: "" },
        { id: 12, nombre: "", link: "", icono: "" },
        { id: 13, nombre: "", link: "", icono: "" },
        { id: 14, nombre: "", link: "", icono: "" },
        { id: 15, nombre: "", link: "", icono: "" },
        { id: 16, nombre: "", link: "", icono: "" },
        { id: 17, nombre: "", link: "", icono: "" },
        { id: 18, nombre: "", link: "", icono: "" },
        { id: 19, nombre: "", link: "", icono: "" },
        { id: 20, nombre: "", link: "", icono: "" },
        { id: 21, nombre: "", link: "", icono: "" },
        { id: 22, nombre: "", link: "", icono: "" },
        { id: 23, nombre: "", link: "", icono: "" },
        { id: 24, nombre: "", link: "", icono: "" },
        { id: 25, nombre: "", link: "", icono: "" },
        { id: 26, nombre: "", link: "", icono: "" },
        { id: 27, nombre: "", link: "", icono: "" },
        { id: 28, nombre: "", link: "", icono: "" },
        { id: 29, nombre: "", link: "", icono: "" },
        { id: 30, nombre: "", link: "", icono: "" },
        { id: 31, nombre: "", link: "", icono: "" },
        { id: 32, nombre: "", link: "", icono: "" },
      ],
      notes: [
        {
          id: 1,
          title: "Ejemplo",
          content: "Escribe una nota aquí",
          color1: "#b91c1c",
          color2: "#FAFAFA",
        },
        {
          id: 2,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 3,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 4,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        { id: 5, title: "", content: "", color1: "#000000", color2: "#FAFAFA" },
        { id: 6, title: "", content: "", color1: "#000000", color2: "#FAFAFA" },
        { id: 7, title: "", content: "", color1: "#000000", color2: "#FAFAFA" },
        { id: 8, title: "", content: "", color1: "#000000", color2: "#FAFAFA" },
        { id: 9, title: "", content: "", color1: "#000000", color2: "#FAFAFA" },
        {
          id: 10,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 11,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 12,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 13,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 14,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 15,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 16,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 17,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 18,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 19,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 20,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 21,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 22,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 23,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 24,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 25,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 26,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 27,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 28,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 29,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 30,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 31,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
        {
          id: 32,
          title: "",
          content: "",
          color1: "#000000",
          color2: "#FAFAFA",
        },
      ],
      // Primera impresión: herramientas que muestran algo útil al instante
      toolbarArea: [
        { id: 11, label: "qr" },
        { id: 2, label: "calculator" },
        { id: 4, label: "colorpicker" },
        { id: 5, label: "conversor" },
      ],
      headerArea: [
        { id: 7, label: "colors" },
        { id: 10, label: "editor" },
        { id: 1, label: "notes" },
        { id: 6, label: "links" },
        { id: 8, label: "apiTester" },
        { id: 9, label: "jwt" },
        { id: 12, label: "webanalyzer" },
        { id: 16, label: "currency" },
        { id: 17, label: "gradients" },
        { id: 18, label: "bgremove" },
        { id: 19, label: "studio" },
        { id: 20, label: "videoTrimmer" },
        { id: 21, label: "voice" },
        { id: 22, label: "datos" },
        { id: 23, label: "contacts" },
        { id: 25, label: "timer" },
        { id: 26, label: "speed" },
      ],
      // Bienvenida de la primera visita
      onboarded: false,
      setOnboarded: () => set({ onboarded: true }),
      // Aplica un backup ya validado (lib/backup.js)
      importData: (partial) => set("theme" in partial ? { ...partial, _themeBase: null } : partial),
      setHeaderArea: (updater) => {
        set((state) => ({
          headerArea:
            typeof updater === "function" ? updater(state.headerArea) : updater,
        }));
      },
      setToolbarArea: (updater) => {
        set((state) => ({
          toolbarArea:
            typeof updater === "function"
              ? updater(state.toolbarArea)
              : updater,
        }));
      },
      setDisplayColors: () => {
        const value = get().displayColors;
        set({ displayColors: !value });
      },
      setDisplayLinks: () => {
        const value = get().displayLinks;
        set({ displayLinks: !value });
      },
      // Función de traslado (ya la tenías)
      moveButton: (id, from, to) => {
        if (from === to) return;
        const source = get()[from];
        const target = get()[to];
        const item = source.find((b) => b.id === id);
        if (!item) return;
        set({
          [from]: source.filter((b) => b.id !== id),
          [to]: [...target, item], // Simplemente se agrega al final del nuevo contenedor
          // Activar la primera herramienta cuenta como "ya entendí"
          ...(to === "toolbarArea" ? { onboarded: true } : {}),
        });
      },

      text: "",
      title: "",
      tabs: {
        header: true,
      },
      api: "http://localhost:3000",
      socketApi: "http://localhost:3000",
      setApi: (api) => set({ api: api }),
      setSocketApi: (socketApi) => {
        set({ socketApi });
      },
      // Abre/cierra el modal de login. Recibe el valor (también lo usa
      // onOpenChange del Dialog); sin argumento alterna.
      setAuthenticate: (value) =>
        set((state) => ({
          authenticate:
            typeof value === "boolean" ? value : !state.authenticate,
        })),
      setText: (text) => set({ text: text }),
      setTitle: (title) => set({ title: title }),
      setBackground: (background) => {
        set({ background });
      },
      setMobileBackground: (mobileBackground) => {
        set({ mobileBackground });
      },
      // Cambios a mano: si el tema adaptativo estaba activo, se desactiva
      setTheme: (color) => {
        set(manualTheme(get(), { theme: `#${color}` }));
      },
      setTextTheme: (color) => {
        set(manualTheme(get(), { textTheme: `#${color}` }));
      },
      setAccent2Theme: (color) => {
        set(manualTheme(get(), { accent2Theme: color ? `#${color.replace("#", "")}` : "" }));
      },
      setInkTheme: (color) => {
        set(manualTheme(get(), { inkTheme: color ? `#${color.replace("#", "")}` : "" }));
      },
      setPalette: ({ theme, textTheme, accent2Theme = "", inkTheme = "" }) => {
        set(manualTheme(get(), { theme, textTheme, accent2Theme, inkTheme }));
      },
      setAdaptiveTheme: (value) => {
        const adaptiveTheme = normalizeAdaptive({ ...get().adaptiveTheme, ...value });
        set({ adaptiveTheme });
        if (adaptiveTheme.mode === "off") applyLiveTheme(set, get, null);
      },
      applyLiveTheme: (palette) => applyLiveTheme(set, get, palette),
      setTabs: (tab) => {
        const tabList = get().tabs;
        const updatedTabList = { ...tabList, [tab]: !tabList[tab] };
        set({ tabs: updatedTabList });
      },

      setColors: (id, text, color) => {
        const colors = get().colors;
        const updatedColors = colors.map((c, i) =>
          i === id ? { ...c, nombre: text, color: color } : c
        );
        set({ colors: updatedColors });
      },
      setLinks: (id, text, link, icono) => {
        const links = get().links;
        const updatedLinks = links.map((c, i) =>
          i === id ? { ...c, nombre: text, link: link, icono: icono } : c
        );
        set({ links: updatedLinks });
      },
      // Misma firma que fireStore: color1 = fondo, color2 = texto,
      // extra = campos opcionales (p. ej. { folder })
      setNotes: (id, title, content, color1, color2, extra = {}) => {
        set({
          notes: get().notes.map((c, i) =>
            i === id
              ? { ...c, title, content, ...(color1 !== undefined && { color1 }), ...(color2 !== undefined && { color2 }), ...extra }
              : c
          ),
        });
      },
      noteFolders: [],
      setNoteFolders: (noteFolders) => set({ noteFolders }),
      favoriteFolders: [],
      setFavoriteFolders: (favoriteFolders) => set({ favoriteFolders }),
      gradients: [],
      setGradients: (gradients) => set({ gradients }),
      restMinutes: 0,
      setRestMinutes: (restMinutes) => set({ restMinutes }),
      apiCollections: [],
      setApiCollections: (updater) =>
        set({
          apiCollections:
            typeof updater === "function" ? updater(get().apiCollections ?? []) : updater,
        }),
      apiEnv: DEFAULT_API_ENV,
      setApiEnv: (updater) =>
        set({ apiEnv: typeof updater === "function" ? updater(get().apiEnv) : updater }),
      // Reordenar (antes solo existía en modo cuenta)
      moveNotes: (from, to) => set({ notes: arrayMove(get().notes, from, to) }),
      moveLink: (from, to) => set({ links: arrayMove(get().links, from, to) }),
      moveColor: (from, to) => set({ colors: arrayMove(get().colors, from, to) }),
    }),
    {
      name: "pagestorage",
      // El estado del modal de login no se guarda: nunca debe reabrirse solo
      // El tema adaptado al fondo no se guarda: se guarda el elegido (_themeBase)
      partialize: ({ authenticate, _themeBase, ...rest }) => {
        if (!_themeBase) return rest;
        const saved = { ...rest };
        for (const k of THEME_KEYS) saved[k] = _themeBase[k];
        return saved;
      },
      merge: (persisted, current) => {
        const next = { ...current, ...persisted, authenticate: false };
        // Herramientas nuevas: se agregan (desactivadas) al header de
        // visitantes con datos guardados, sin tocar nada más
        // La grabadora se unió al estudio de cámara (conserva su sitio)
        const retired = retireRecorder(persisted?.headerArea, persisted?.toolbarArea);
        if (retired) Object.assign(next, retired);
        const header = retired?.headerArea ?? persisted?.headerArea;
        const toolbar = retired?.toolbarArea ?? persisted?.toolbarArea;
        if (Array.isArray(header) && Array.isArray(toolbar)) {
          const all = [...header, ...toolbar];
          const labels = new Set(all.map((b) => b?.label));
          const missing = [...current.headerArea, ...current.toolbarArea].filter(
            (b) => !labels.has(b.label)
          );
          if (missing.length) {
            let id = Math.max(0, ...all.map((b) => Number(b?.id) || 0));
            next.headerArea = [...header, ...missing.map((b) => ({ ...b, id: ++id }))];
          }
        }
        // Más casillas para colores, enlaces y notas (vacías, al final)
        for (const key of Object.keys(SLOT_MINIMUMS)) {
          const extended = extendSlots(key, next[key]);
          if (extended) next[key] = extended;
        }
        return next;
      },
    }
  )
);

export const usePageStore = (selector) =>
  useStore(pageStore, selector ?? ((s) => s));
