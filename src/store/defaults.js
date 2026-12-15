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
];

export const DEFAULT_TOOLBAR_AREA = [
  { id: 2, label: "calculator" },
  { id: 3, label: "recorder" },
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
];

export function createDefaultUserData(uid) {
  return {
    uid,
    backgroundType: "image",
    background: "/background.webp",
    mobileBackground: "/background.webp",
    theme: "#b91c1c",
    textTheme: "#fafafa",
    displayColors: true,
    displayLinks: true,
    period: "all",
    completed: true,
    images: [],
    task: [],
    mode: "tools",
    lastTaskId: 0,
    colors: Array.from({ length: 48 }, (_, i) => {
      if (i === 0) return { id: 1, nombre: "tema", color: "b91c1c" };
      if (i === 1) return { id: 2, nombre: "texto", color: "fafafa" };
      return { id: i + 1, nombre: "", color: "" };
    }),
    links: Array.from({ length: 48 }, (_, i) =>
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
      recorder: false,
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
    notes: Array.from({ length: 32 }, (_, i) =>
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
  };
}

// Corrige datos antiguos sin perder nada. Devuelve solo los campos que cambian.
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

  return fixes;
}
