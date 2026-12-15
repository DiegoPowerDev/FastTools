import { useState, useEffect } from "react";

// Reloj compartido.
// - intervalMs: cada cuánto se actualiza (1000 = segundos; usar más para
//   cosas que no necesitan precisión de segundos y así evitar re-renders).
// - Se pausa cuando la pestaña está oculta y se resincroniza al volver.
export function useClock(intervalMs = 1000) {
  const [time, setTime] = useState(() => new Date());

  useEffect(() => {
    let id = null;
    const start = () => {
      if (id !== null) return;
      setTime(new Date());
      id = setInterval(() => setTime(new Date()), intervalMs);
    };
    const stop = () => {
      if (id === null) return;
      clearInterval(id);
      id = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);

  return time;
}
