// Utilidades compartidas de la agenda (fechas, estados y etiquetas)

export const toDate = (v) => (v?.toDate?.() ?? (v ? new Date(v) : null));

export const FREQ = {
  daily: { label: "Diaria", short: "DÍA" },
  weekly: { label: "Semanal", short: "SEM" },
  monthly: { label: "Mensual", short: "MES" },
  special: { label: "Especial", short: "ESP" },
  none: { label: "Única", short: "—" },
};

export const STATUS = {
  completed: { label: "Completada", color: "#4ade80" },
  expired: { label: "Vencida", color: "#E31B1C" },
  risk: { label: "Por vencer", color: "#E31B1C" },
  warn: { label: "En curso", color: "#D8C901" },
  ok: { label: "A tiempo", color: "#b2dddd" },
};

// Estado de una tarea según el tiempo transcurrido entre inicio y fin (en tercios)
export function taskStatus(task, now = new Date()) {
  const start = toDate(task.startDate);
  const end = toDate(task.endDate);
  const t = now.getTime();
  const total = start && end ? Math.max(end - start, 1) : 1;
  const pct = start && end ? Math.min(Math.max((t - start) / total, 0), 1) : 0;
  let key = "ok";
  if (task.state === "completed") key = "completed";
  else if (end && t > end) key = "expired";
  else if (pct >= 2 / 3) key = "risk";
  else if (pct >= 1 / 3) key = "warn";
  return { key, ...STATUS[key], pct, start, end };
}

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const UNITS = [
  ["year", 365 * 864e5],
  ["month", 30 * 864e5],
  ["week", 7 * 864e5],
  ["day", 864e5],
  ["hour", 36e5],
  ["minute", 6e4],
];

// "en 3 horas", "hace 2 días"…
export function relative(date, now = new Date()) {
  if (!date) return "";
  const diff = date - now;
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms || unit === "minute") return rtf.format(Math.round(diff / ms), unit);
  }
  return "";
}

export const fmtDate = (d) =>
  d
    ? d.toLocaleString("es", { weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

export const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

// Fecha de fin según la frecuencia elegida al crear
export function endFor(frequency, { weekday = 0, custom = null } = {}) {
  const now = new Date();
  if (frequency === "daily") return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  if (frequency === "monthly") return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  if (frequency === "weekly") {
    let diff = Number(weekday) - now.getDay();
    if (diff < 0) diff += 7; // hoy cuenta si se elige el día de hoy
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff, 23, 59, 59, 999);
  }
  return custom;
}

export async function downloadFile(url, filename) {
  const res = await fetch(url);
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Grupo de una tarea única según su fecha de fin
export const GROUPS = [
  { id: "vencidas", label: "Vencidas", color: "#f87171" },
  { id: "hoy", label: "Hoy", color: "#facc15" },
  { id: "manana", label: "Mañana", color: null },
  { id: "semana", label: "Próximos 7 días", color: null },
  { id: "despues", label: "Más adelante", color: null },
];

export function dueGroup(end, now = new Date()) {
  if (!end) return "despues";
  if (end < now) return "vencidas";
  const days = Math.round((startOfDay(end) - startOfDay(now)) / 864e5);
  if (days <= 0) return "hoy";
  if (days === 1) return "manana";
  if (days <= 7) return "semana";
  return "despues";
}

// "hoy 23:59", "mañana 10:00", "vie 19 dic"
export function dueLabel(end, now = new Date()) {
  if (!end) return "";
  const hm = end.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((startOfDay(end) - startOfDay(now)) / 864e5);
  if (days === 0) return `hoy ${hm}`;
  if (days === 1) return `mañana ${hm}`;
  if (days === -1) return `ayer ${hm}`;
  if (days > 1 && days < 7) return `${end.toLocaleDateString("es", { weekday: "long" })} ${hm}`;
  return end.toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" });
}

// Fecha de fin para los atajos de "tarea única"
export function presetEnd(id) {
  const d = new Date();
  if (id === "hoy") d.setHours(23, 59, 0, 0);
  else if (id === "manana") {
    d.setDate(d.getDate() + 1);
    d.setHours(23, 59, 0, 0);
  } else if (id === "semana") {
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); // domingo
    d.setHours(23, 59, 0, 0);
  } else return null;
  return d;
}

export const isRoutine = (t) => ["daily", "weekly", "monthly"].includes(t.frequency);
export const isDone = (t) => t.state === "completed";

// Urgente = vencida o a punto de vencer (la usan la agenda y las notificaciones)
export function isUrgent(t, now) {
  if (isDone(t)) return false;
  const st = taskStatus(t, now);
  if (!st.end) return false;
  if (st.end < now) return true;
  if (isRoutine(t)) return st.pct >= 2 / 3; // último tercio del periodo
  return st.end - now <= 864e5 || st.pct >= 2 / 3; // vence en menos de 24 h
}

// Racha de una rutina: periodos seguidos completados (+1 si el actual ya está hecho)
const STREAK_UNIT = {
  daily: ["día", "días"],
  weekly: ["semana", "semanas"],
  monthly: ["mes", "meses"],
};
export const STREAK_TIERS = [
  { min: 30, label: "Leyenda", color: "#e879f9" },
  { min: 10, label: "Oro", color: "#facc15" },
  { min: 5, label: "Plata", color: "#cbd5e1" },
  { min: 3, label: "Bronce", color: "#f59e0b" },
];
export function streakInfo(task) {
  if (!isRoutine(task)) return null;
  const streak = (task.streak ?? 0) + (isDone(task) ? 1 : 0);
  const best = Math.max(task.bestStreak ?? 0, streak);
  const [one, many] = STREAK_UNIT[task.frequency] ?? ["vez", "veces"];
  const tier = STREAK_TIERS.find((t) => streak >= t.min) ?? null;
  const next = [...STREAK_TIERS].reverse().find((t) => streak < t.min) ?? null;
  return {
    streak,
    best,
    tier,
    next,
    text: `${streak} ${streak === 1 ? one : many} seguid${one === "semana" ? (streak === 1 ? "a" : "as") : streak === 1 ? "o" : "os"}`,
    unit: many,
  };
}
