"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { IconBackspace, IconCopy, IconEqual, IconKeyboard, IconTrash } from "@tabler/icons-react";
import toast from "react-hot-toast";
import { evaluate, previewEvaluate, formatNumber } from "@/lib/calc";

const OPERATORS = ["+", "-", "*", "/", "^"];
const KEYS = ["7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "(", "0", ")", "+"];
const LABEL = { "*": "×", "/": "÷", "-": "−" };
const pretty = (s) => s.replace(/[*/-]/g, (c) => LABEL[c]);
const MAX_HISTORY = 30;
const HISTORY_KEY = "ft-calc-history";
// Fila científica: [etiqueta, texto que se añade, ayuda]
const SCI = [
  ["√", "√(", "Raíz cuadrada"],
  ["x²", "^2", "Al cuadrado"],
  ["xʸ", "^", "Potencia"],
  ["π", "π", "Pi"],
  ["e", "e", "Número e"],
  ["log", "log(", "Logaritmo base 10"],
  ["ln", "ln(", "Logaritmo natural"],
];

const Calculator = ({ theme = "#3b82f6", textTheme = "#ffffff" }) => {
  const [input, setInput] = useState("");
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]); // [{ expr, value }]
  // El historial se guarda en este navegador
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY));
      if (Array.isArray(saved)) setHistory(saved.slice(0, MAX_HISTORY));
    } catch {}
  }, []);
  const saveHistory = (updater) =>
    setHistory((h) => {
      const next = typeof updater === "function" ? updater(h) : updater;
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  const [focused, setFocused] = useState(false);
  // Tras "=", escribir un número empieza una operación nueva; un operador continúa con el resultado
  const [justEvaluated, setJustEvaluated] = useState(false);
  const rootRef = useRef(null);

  const preview = previewEvaluate(input);

  const append = useCallback((value) => {
    setError(null);
    setJustEvaluated(false);
    setInput((current) => {
      const prev = justEvaluated && /[0-9.(]/.test(value) ? "" : current;
      const last = prev.slice(-1);
      if (prev === "" && ["*", "/", "%", ")", "^"].includes(value)) return prev;
      // Operador tras operador: se reemplaza (permite "2*-3")
      if (OPERATORS.includes(last) && OPERATORS.includes(value)) {
        if (value === "-" && (last === "*" || last === "/")) return prev + value;
        return prev.replace(/[+\-*/]+$/, "") + value;
      }
      if (value === ".") {
        const lastNumber = prev.split(/[+\-*/()%^]/).pop();
        if (lastNumber.includes(".")) return prev;
        if (lastNumber === "") return prev + "0.";
      }
      if (value === ")") {
        const open = (prev.match(/\(/g) || []).length - (prev.match(/\)/g) || []).length;
        if (open <= 0 || OPERATORS.includes(last) || last === "(") return prev;
      }
      if (value === "%" && (OPERATORS.includes(last) || last === "(" || last === "%")) return prev;
      return prev + value;
    });
  }, [justEvaluated]);

  const backspace = useCallback(() => {
    setError(null);
    setJustEvaluated(false);
    setInput((prev) => prev.slice(0, -1));
  }, []);

  const clear = useCallback(() => {
    setError(null);
    setInput("");
  }, []);

  const equals = () => {
    if (!input) return;
    try {
      const value = evaluate(input);
      if (value === null) return;
      if (String(value) !== input) {
        saveHistory((h) => [{ expr: input, value }, ...h].slice(0, MAX_HISTORY));
      }
      setError(null);
      setInput(String(value));
      setJustEvaluated(true);
    } catch (e) {
      setError(e.message);
    }
  };

  const copy = async (value) => {
    if (value === null || value === undefined) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`Copiado: ${value}`);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  // Teclado: solo cuando la calculadora tiene el foco (no roba teclas a notas, etc.)
  const onKeyDown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) {
      if ((e.metaKey || e.ctrlKey) && e.key === "c" && preview !== null) {
        e.preventDefault();
        copy(preview);
      }
      return;
    }
    const k = e.key;
    if (/^[0-9]$/.test(k) || ["+", "-", "*", "/", "(", ")", ".", "%", "^"].includes(k)) {
      append(k);
    } else if (k === ",") {
      append(".");
    } else if (k === "x" || k === "X") {
      append("*");
    } else if (k === "Enter" || k === "=") {
      equals();
    } else if (k === "Backspace") {
      backspace();
    } else if (k === "Escape" || k === "Delete") {
      clear();
    } else {
      return;
    }
    e.preventDefault();
  };

  const cell = {
    borderTop: `1px solid ${textTheme}30`,
    borderLeft: `1px solid ${textTheme}30`,
    color: textTheme,
  };
  const keyClass =
    "min-h-10 md:min-h-0 select-none font-mono text-lg md:text-xl font-semibold transition-[transform,opacity,filter] duration-100 hover:brightness-125 active:scale-95";

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      onMouseDown={(e) => {
        // Al pulsar cualquier botón, el foco queda en la calculadora para seguir con teclado
        if (e.target.tagName !== "BUTTON") return;
        e.preventDefault();
        rootRef.current?.focus({ preventScroll: true });
      }}
      style={{ border: `2px solid ${theme}`, color: textTheme }}
      className="h-full rounded-xl overflow-hidden shadow-2xl flex flex-col outline-none"
    >
      <div
        style={{ backgroundColor: theme }}
        className="h-14 shrink-0 flex items-center justify-between px-3 w-full"
      >
        <span
          title="Haz clic en la calculadora y escribe: 0-9 + - * / ( ) % ^ · Enter · Retroceso · Esc"
          className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest transition-opacity duration-200"
          style={{ opacity: focused ? 1 : 0.45 }}
        >
          <IconKeyboard size={16} />
          <span className="hidden sm:inline">{focused ? "teclado activo" : "clic para escribir"}</span>
        </span>
        <div className="ft-title text-xl font-bold uppercase">Calculadora</div>
        <span className="w-[86px]" />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 grid-rows-[auto_1fr] md:grid-rows-1">
        {/* Pantalla + historial */}
        <div className="bg-black h-full min-h-0 flex flex-col">
          <div className="flex justify-between gap-2 px-4 pt-2 md:pt-3 font-mono text-[11px] uppercase tracking-widest text-ft-ink/40">
            {error ? <span className="text-ft-danger">⚠ {error}</span> : <span className="hidden md:inline">resultado</span>}
            {/* En móvil la expresión va aquí para ahorrar altura */}
            <span
              style={{ color: error ? "#f87171" : textTheme }}
              className="md:hidden ml-auto normal-case tracking-normal text-sm truncate"
            >
              {input ? pretty(input) : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => copy(preview)}
            title="Copiar resultado"
            className="group flex items-center justify-end gap-2 px-4 py-1 md:py-2 text-right"
          >
            <IconCopy size={16} className="opacity-0 group-hover:opacity-60 transition-opacity" />
            <span
              className={`font-mono font-bold tabular-nums break-all ${
                String(preview ?? "").length > 14 ? "text-xl md:text-2xl" : "text-2xl md:text-4xl"
              }`}
            >
              {preview === null ? "0" : formatNumber(preview)}
            </span>
          </button>

          <div className="hidden md:flex flex-col gap-0.5 px-2 pb-2 mt-auto min-h-0 overflow-y-auto">
            {history.length > 0 && (
              <div className="flex items-center justify-between px-2 pb-1 font-mono text-[10px] uppercase tracking-widest text-ft-ink/30">
                <span>historial · {history.length}</span>
                <button
                  type="button"
                  onClick={() => saveHistory([])}
                  aria-label="Borrar historial"
                  title="Borrar historial"
                  className="rounded-[3px] p-1 hover:bg-white/10 hover:text-ft-ink"
                >
                  <IconTrash size={13} />
                </button>
              </div>
            )}
            {history.map((h, i) => (
              <button
                key={i}
                type="button"
                style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
                onClick={() => {
                  setError(null);
                  setInput(String(h.value));
                }}
                title="Usar este resultado"
                className="ft-rise flex shrink-0 justify-between gap-3 rounded-[3px] px-2 py-1 font-mono text-xs text-ft-ink/50 hover:bg-white/5 hover:text-ft-ink"
              >
                <span className="truncate">{pretty(h.expr)}</span>
                <span style={{ color: textTheme }} className="shrink-0">
                  = {formatNumber(h.value)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Teclado */}
        <div className="grid grid-rows-[auto_1fr_auto] md:grid-rows-[auto_auto_1fr_auto] min-h-0">
          <div
            style={{ borderLeft: `1px solid ${textTheme}30` }}
            className="hidden md:flex items-center justify-end bg-black px-4 h-14 overflow-x-auto"
          >
            <span
              style={{ color: error ? "#f87171" : textTheme }}
              className="font-mono text-xl md:text-2xl whitespace-nowrap"
            >
              {input ? pretty(input) : <span className="text-ft-ink/30">0</span>}
            </span>
          </div>

          <div className="grid grid-cols-7">
            {SCI.map(([label, value, help]) => (
              <button
                key={label}
                type="button"
                title={help}
                aria-label={help}
                style={{ ...cell, backgroundColor: "black" }}
                onClick={() => append(value)}
                className="h-10 select-none font-mono text-sm font-semibold transition-[transform,opacity,filter] duration-100 hover:brightness-125 active:scale-95"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4">
            {KEYS.map((symbol) => {
              const isOp = ["(", "/", "*", "-", "+", ")"].includes(symbol);
              return (
                <button
                  key={symbol}
                  type="button"
                  aria-label={symbol}
                  style={{ ...cell, backgroundColor: isOp ? "black" : theme }}
                  onClick={() => append(symbol)}
                  className={keyClass}
                >
                  {LABEL[symbol] ?? symbol}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-5 md:h-14">
            <button type="button" aria-label="." style={{ ...cell, backgroundColor: theme }} onClick={() => append(".")} className={keyClass}>
              .
            </button>
            <button type="button" aria-label="%" style={{ ...cell, backgroundColor: "black" }} onClick={() => append("%")} className={keyClass}>
              %
            </button>
            <button
              type="button"
              aria-label="igual"
              style={{ ...cell, backgroundColor: textTheme, color: theme }}
              onClick={equals}
              className={`${keyClass} flex items-center justify-center`}
            >
              <IconEqual size={28} />
            </button>
            <button
              type="button"
              aria-label="borrar"
              style={{ ...cell, color: "white" }}
              onClick={backspace}
              className={`${keyClass} bg-ft-danger flex items-center justify-center`}
            >
              <IconBackspace size={26} />
            </button>
            <button
              type="button"
              aria-label="limpiar todo"
              style={{ ...cell, color: "black" }}
              onClick={clear}
              className={`${keyClass} bg-white text-sm`}
            >
              AC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Calculator;
