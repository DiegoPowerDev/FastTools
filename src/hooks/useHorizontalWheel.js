import { useEffect } from "react";

// Convierte la rueda vertical en scroll horizontal dentro de un contenedor,
// sin romper el trackpad:
// - Deslizar en horizontal con el trackpad usa el scroll nativo (con inercia).
// - Trackpad vertical: desplazamiento 1:1, instantáneo (fluido como macOS).
// - Rueda de mouse: saltos más largos y animados.
// - En los bordes no bloquea el evento, así la página sigue haciendo scroll.
export function useHorizontalWheel(ref, { mouseSpeed = 2.5 } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onWheel = (e) => {
      if (e.ctrlKey) return; // pellizco para zoom
      if (el.scrollWidth <= el.clientWidth) return; // nada que desplazar
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // gesto horizontal: nativo

      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 16; // líneas → píxeles
      else if (e.deltaMode === 2) delta *= el.clientWidth; // páginas → píxeles

      const atStart = el.scrollLeft <= 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      if ((delta < 0 && atStart) || (delta > 0 && atEnd)) return;

      e.preventDefault();
      // Los trackpads envían deltas pequeños y continuos; la rueda del mouse,
      // saltos grandes y discretos.
      const isMouseWheel = e.deltaMode !== 0 || Math.abs(e.deltaY) >= 50;
      el.scrollBy({
        left: isMouseWheel ? delta * mouseSpeed : delta,
        behavior: isMouseWheel ? "smooth" : "instant",
      });
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [ref, mouseSpeed]);
}
