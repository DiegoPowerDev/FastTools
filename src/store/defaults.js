// Fuente única de los datos por defecto de un usuario nuevo (Firestore: stores/{uid}).
// La usan el registro (firebase/auth.js) y el store (store/fireStore.js).

// Campos que se guardan en Firestore. Todo lo demás del store es estado de UI.
export const PERSISTED_KEYS = [
  "mode",
  "backgroundType",
  "background",
  "mobileBackground",
  "images",
  "theme",
  "textTheme",
  "accent2Theme",
  "inkTheme",
  "adaptiveTheme",
  "displayColors",
  "displayLinks",
  "task",
  "completed",
  "period",
  "lastTaskId",
  "colors",
  "links",
  "text",
  "title",
  "tabs",
  "notes",
  "toolbarArea",
  "headerArea",
  "api",
  "socketApi",
  "noteFolders",
  "favoriteFolders",
  "gradients",
  "restMinutes",
  "rotation",
  "apiCollections",
  "apiEnv",
  "vault",
];

// Casillas mínimas de cada lista. Subir estos números solo agrega casillas
// vacías al final (extendSlots): nunca se recorta ni se mueve nada guardado.
export const SLOT_MINIMUMS = { colors: 96, links: 96, notes: 64 };
const EMPTY_SLOT = {
  colors: () => ({ nombre: "", color: "" }),
  links: () => ({ nombre: "", link: "", icono: "" }),
  notes: () => ({ title: "", content: "", color1: "", color2: "" }),
};
export function extendSlots(key, list) {
  const min = SLOT_MINIMUMS[key];
  if (!Array.isArray(list) || !list.length || list.length >= min) return null;
  let id = Math.max(0, ...list.map((x) => Number(x?.id) || 0));
  const extra = Array.from({ length: min - list.length }, () => ({ id: ++id, ...EMPTY_SLOT[key]() }));
  return [...list, ...extra];
}

// Valores iniciales de las funciones nuevas (los usuarios antiguos no tienen
// estos campos: se usan estos hasta que los cambien, sin migrar nada).
export const DEFAULT_ROTATION = { enabled: false, minutes: 30, source: "all", items: [], offset: 0 };
export const DEFAULT_API_ENV = {
  active: 0,
  envs: [
    {
      name: "Local",
      vars: [
        { key: "baseUrl", value: "http://localhost:3000" },
        { key: "token", value: "" },
      ],
    },
  ],
};

export const DEFAULT_TOOLBAR_AREA = [
  { id: 2, label: "calculator" },
  { id: 3, label: "studio" },
  { id: 4, label: "colorpicker" },
  { id: 5, label: "conversor" },
  { id: 7, label: "colors" },
  { id: 10, label: "editor" },
  { id: 11, label: "qr" },
];

export const DEFAULT_HEADER_AREA = [
  { id: 1, label: "notes" },
  { id: 6, label: "links" },
  { id: 8, label: "apiTester" },
  { id: 9, label: "jwt" },
  { id: 12, label: "videoTrimmer" },
  { id: 13, label: "webanalyzer" },
  { id: 14, label: "pdf" },
  { id: 15, label: "vault" },
  { id: 16, label: "currency" },
  { id: 17, label: "gradients" },
  { id: 18, label: "bgremove" },
  { id: 21, label: "voice" },
  { id: 22, label: "datos" },
  { id: 23, label: "contacts" },
  { id: 24, label: "webhooks" },
  { id: 25, label: "timer" },
  { id: 26, label: "speed" },
];

export function createDefaultUserData(uid) {
  return {
    uid,
    backgroundType: "image",
    background: "/background.webp",
    mobileBackground: "/background.webp",
    theme: "#b91c1c",
    textTheme: "#fafafa",
    // Opcionales: vacío = automático (src/lib/palette.js)
    accent2Theme: "",
    inkTheme: "",
    // Tema adaptativo al fondo (src/store/liveTheme.js)
    adaptiveTheme: { mode: "off", style: "fondo" },
    displayColors: true,
    displayLinks: true,
    period: "all",
    completed: true,
    images: [],
    task: [],
    mode: "tools",
    lastTaskId: 0,
    colors: Array.from({ length: SLOT_MINIMUMS.colors }, (_, i) => {
      if (i === 0) return { id: 1, nombre: "tema", color: "b91c1c" };
      if (i === 1) return { id: 2, nombre: "texto", color: "fafafa" };
      return { id: i + 1, nombre: "", color: "" };
    }),
    links: Array.from({ length: SLOT_MINIMUMS.links }, (_, i) =>
      i === 0
        ? {
            id: 1,
            nombre: "Fasttools",
            link: "https://fasttools.vercel.app",
            icono: "https://fasttools.vercel.app/icono.png",
          }
        : { id: i + 1, nombre: "", link: "", icono: "" }
    ),
    text: "",
    title: "",
    tabs: {
      header: true,
      calculator: false,
      notes: false,
      conversor: false,
      links: false,
      colors: false,
      apiTester: false,
      jwt: false,
      editor: false,
      qr: false,
      colorpicker: false,
    },
    notes: Array.from({ length: SLOT_MINIMUMS.notes }, (_, i) =>
      i === 0
        ? {
            id: 1,
            title: "Ejemplo",
            content: "Escribe una nota aquí",
            color1: "#b91c1c",
            color2: "#FAFAFA",
          }
        : {
            id: i + 1,
            title: "",
            content: "",
            color1: i === 1 ? "#000000" : "",
            color2: "#FAFAFA",
          }
    ),
    toolbarArea: DEFAULT_TOOLBAR_AREA,
    headerArea: DEFAULT_HEADER_AREA,
    api: "http://localhost:3000",
    socketApi: "http://localhost:3000",
    noteFolders: [],
    favoriteFolders: [],
    gradients: [],
    restMinutes: 0,
    rotation: DEFAULT_ROTATION,
    apiCollections: [],
    apiEnv: DEFAULT_API_ENV,
    // Baúl de contraseñas: solo texto cifrado en el navegador (o null)
    vault: null,
  };
}

// Corrige datos antiguos sin perder nada. Devuelve solo los campos que cambian.
// La "Grabadora de pantalla" se unió al "Estudio de cámara": donde estaba la
// grabadora queda el estudio (mismo sitio y estado), o se quita si el estudio
// ya existe. Devuelve null si no hay nada que cambiar.
export function retireRecorder(header, toolbar) {
  if (!Array.isArray(header) || !Array.isArray(toolbar)) return null;
  const all = [...header, ...toolbar];
  if (!all.some((b) => b?.label === "recorder")) return null;
  const studioInHeader = header.find((b) => b?.label === "studio");
  const studioActive = toolbar.some((b) => b?.label === "studio");
  let placed = studioActive || (!!studioInHeader && !toolbar.some((b) => b?.label === "recorder"));
  const swap = (b) => {
    if (b?.label !== "recorder") return [b];
    if (placed) return [];
    placed = true;
    // Si el estudio estaba en el header, se mueve aquí con su mismo id
    return [studioInHeader ? { ...studioInHeader } : { ...b, label: "studio" }];
  };
  // La barra primero: si la grabadora estaba activa, el estudio queda activo
  const toolbarArea = toolbar.flatMap(swap);
  const movedStudio = studioInHeader && toolbarArea.some((b) => b?.label === "studio");
  const headerArea = header.flatMap((b) => (movedStudio && b === studioInHeader ? [] : swap(b)));
  return { headerArea, toolbarArea };
}

export function migrateUserData(data) {
  const fixes = {};

  // Error histórico: "webanalyler" en lugar de "webanalyzer"
  for (const area of ["headerArea", "toolbarArea"]) {
    const list = data[area];
    if (Array.isArray(list) && list.some((b) => b?.label === "webanalyler")) {
      fixes[area] = list.map((b) =>
        b?.label === "webanalyler" ? { ...b, label: "webanalyzer" } : b
      );
    }
  }

  // El fondo por defecto apuntaba a un archivo inexistente
  for (const key of ["background", "mobileBackground"]) {
    if (data[key] === "/background.png") fixes[key] = "/background.webp";
  }

  const retired = retireRecorder(fixes.headerArea ?? data.headerArea, fixes.toolbarArea ?? data.toolbarArea);
  if (retired) Object.assign(fixes, retired);

  // Herramientas nuevas: se agregan (desactivadas) al header de usuarios antiguos
  const header = fixes.headerArea ?? data.headerArea;
  const toolbar = fixes.toolbarArea ?? data.toolbarArea;
  if (Array.isArray(header) && Array.isArray(toolbar)) {
    const all = [...header, ...toolbar];
    const labels = new Set(all.map((b) => b?.label));
    const missing = [...DEFAULT_HEADER_AREA, ...DEFAULT_TOOLBAR_AREA].filter(
      (b) => !labels.has(b.label)
    );
    if (missing.length) {
      let nextId = Math.max(0, ...all.map((b) => Number(b?.id) || 0));
      const ids = new Set(all.map((b) => b?.id));
      fixes.headerArea = [
        ...header,
        ...missing.map((b) => ({ ...b, id: ids.has(b.id) ? ++nextId : b.id })),
      ];
    }
  }

  // Más casillas para colores, enlaces y notas (se agregan vacías al final)
  for (const key of Object.keys(SLOT_MINIMUMS)) {
    const extended = extendSlots(key, data[key]);
    if (extended) fixes[key] = extended;
  }

  return fixes;
}
