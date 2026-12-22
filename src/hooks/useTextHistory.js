"use client";
// Historial de deshacer/rehacer para un textarea controlado. El del navegador
// se pierde cuando el texto cambia por código (botones de Markdown), así que
// se lleva uno propio: ⌘/Ctrl+Z deshace; ⌘/Ctrl+Shift+Z o Ctrl+Y rehacen.
import { useCallback, useEffect, useRef, useState } from "react";

const MAX = 200;
const GROUP_MS = 900; // lo escrito seguido se deshace de una vez

export function useTextHistory(value, setValue, ref, resetKey) {
  const past = useRef([]);
  const future = useRef([]);
  const sel = useRef({ s: 0, e: 0 });
  const lastTyped = useRef(0);
  const valueRef = useRef(value);
  const [, bump] = useState(0);
  valueRef.current = value;

  // Otra nota: historial nuevo
  useEffect(() => {
    past.current = [];
    future.current = [];
    lastTyped.current = 0;
    bump((n) => n + 1);
  }, [resetKey]);

  const snapshot = () => ({ v: valueRef.current, ...sel.current });
  const push = () => {
    past.current.push(snapshot());
    if (past.current.length > MAX) past.current.shift();
    future.current = [];
    bump((n) => n + 1);
  };

  const restore = (entry) => {
    setValue(entry.v);
    sel.current = { s: entry.s, e: entry.e };
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(Math.min(entry.s, entry.v.length), Math.min(entry.e, entry.v.length));
    });
  };

  const undo = useCallback(() => {
    const entry = past.current.pop();
    if (!entry) return false;
    future.current.push(snapshot());
    lastTyped.current = 0;
    restore(entry);
    bump((n) => n + 1);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const redo = useCallback(() => {
    const entry = future.current.pop();
    if (!entry) return false;
    past.current.push(snapshot());
    lastTyped.current = 0;
    restore(entry);
    bump((n) => n + 1);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cambio hecho por código (botones): siempre es un paso propio
  const apply = (next, start, end) => {
    push();
    lastTyped.current = 0;
    setValue(next);
    sel.current = { s: start, e: end };
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start, end);
    });
  };

  const onChange = (e) => {
    const next = e.target.value;
    const now = Date.now();
    const prev = valueRef.current;
    // Nuevo paso si hubo una pausa, un salto de línea o se borró/pegó un bloque
    const newLine = next.length > prev.length && next.slice(sel.current.s, e.target.selectionStart).includes("\n");
    const big = Math.abs(next.length - prev.length) > 1;
    if (now - lastTyped.current > GROUP_MS || newLine || big) push();
    lastTyped.current = big || newLine ? 0 : now;
    setValue(next);
    sel.current = { s: e.target.selectionStart, e: e.target.selectionEnd };
  };

  const onSelect = (e) => {
    sel.current = { s: e.target.selectionStart, e: e.target.selectionEnd };
  };

  const onKeyDown = (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      undo();
    } else if ((k === "z" && e.shiftKey) || (k === "y" && e.ctrlKey && !e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      redo();
    }
  };

  return {
    bind: { onChange, onSelect, onKeyDown },
    apply,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
