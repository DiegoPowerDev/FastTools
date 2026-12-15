"use client";
// Notificaciones del navegador cuando una tarea pasa a urgente o vence.
// Funciona en cualquier vista de /welcome (no solo en la agenda) y avisa una
// sola vez por tarea y periodo. La preferencia es de este equipo (localStorage),
// igual que el permiso de notificaciones del navegador.
import { useEffect, useState, useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import { IconBell, IconBellOff } from "@tabler/icons-react";
import { useFireStore } from "@/store/fireStore";
import { isUrgent, relative, toDate } from "./taskUtils";

const PREF_KEY = "ft-notify";
const SENT_KEY = "ft-notified";
const supported = () => typeof window !== "undefined" && "Notification" in window;

// Preferencia compartida entre el botón y el notificador
const listeners = new Set();
const getPref = () => {
  try {
    return localStorage.getItem(PREF_KEY) === "1";
  } catch {
    return false;
  }
};
const setPref = (on) => {
  try {
    localStorage.setItem(PREF_KEY, on ? "1" : "0");
  } catch {}
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const usePref = () => useSyncExternalStore(subscribe, getPref, () => false);

const loadSent = () => {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) || "{}");
  } catch {
    return {};
  }
};

export default function TaskNotifier() {
  const tasks = useFireStore((s) => s.task);
  const enabled = usePref();
  // Reloj propio que NO se pausa con la pestaña oculta: justo ahí es cuando
  // sirve el aviso. Es un componente vacío, así que re-renderizar no cuesta nada.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(id);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !supported() || Notification.permission !== "granted") return;
    const sent = loadSent();
    let changed = false;
    for (const t of tasks ?? []) {
      if (!isUrgent(t, now)) continue;
      const end = toDate(t.endDate);
      if (!end) continue;
      const overdue = end < now;
      // Una clave por tarea, periodo y fase (por vencer / vencida)
      const key = `${t.id}:${end.getTime()}:${overdue ? "v" : "u"}`;
      if (sent[key]) continue;
      sent[key] = Date.now();
      changed = true;
      try {
        const n = new Notification(overdue ? `Venció: ${t.name}` : `Por vencer: ${t.name}`, {
          body: overdue ? `Venció ${relative(end, now)}` : `Vence ${relative(end, now)}`,
          icon: "/icono.png",
          tag: `ft-task-${t.id}`,
        });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      } catch {
        // Algunos navegadores móviles solo permiten notificaciones vía service worker
      }
    }
    if (changed) {
      // Limpiar avisos de hace más de 60 días
      const limit = Date.now() - 60 * 864e5;
      for (const k of Object.keys(sent)) if (sent[k] < limit) delete sent[k];
      try {
        localStorage.setItem(SENT_KEY, JSON.stringify(sent));
      } catch {}
    }
  }, [tasks, now, enabled]);

  return null;
}

// Botón de la barra de la agenda: activa/desactiva los avisos
export function NotifyButton({ textTheme, theme }) {
  const enabled = usePref();
  const [perm, setPerm] = useState("default");
  useEffect(() => setPerm(supported() ? Notification.permission : "unsupported"), []);
  const on = enabled && perm === "granted";

  const toggle = async () => {
    if (!supported()) return toast.error("Este navegador no admite notificaciones");
    if (on) {
      setPref(false);
      return toast("Avisos desactivados", { icon: "🔕" });
    }
    let p = Notification.permission;
    if (p === "default") p = await Notification.requestPermission();
    setPerm(p);
    if (p !== "granted") {
      return toast.error("Permiso denegado: actívalo en la configuración del navegador");
    }
    setPref(true);
    toast.success("Te avisaré cuando una tarea esté por vencer");
  };

  const label = on ? "Desactivar avisos de tareas urgentes" : "Avisarme cuando una tarea esté por vencer";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-pressed={on}
      style={on ? { backgroundColor: textTheme, color: theme, border: `1px solid ${textTheme}` } : { backgroundColor: "#000000b3", color: textTheme, border: `1px solid ${textTheme}50` }}
      className="flex h-9 items-center rounded-[4px] px-3 transition-transform duration-150 hover:-translate-y-0.5 active:scale-95"
    >
      {on ? <IconBell size={16} /> : <IconBellOff size={16} />}
    </button>
  );
}
