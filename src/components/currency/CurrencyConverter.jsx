"use client";
// Conversor de moneda con tipos de referencia diarios (ver /api/currency).
// Preferencias y última tabla de tipos en localStorage del navegador:
// abre al instante y sigue funcionando sin conexión con los últimos tipos.
import { useCallback, useEffect, useMemo, useState } from "react";
import { IconArrowsMaximize, IconArrowsMinimize } from "@tabler/icons-react";
import { useIsMobile } from "@/hooks/useIsMobile";
import toast from "react-hot-toast";
import {
  ArrowClockwiseIcon,
  ArrowsLeftRightIcon,
  CopyIcon,
  StarIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const RATES_KEY = "ft-fx-rates";
const PREFS_KEY = "ft-fx-prefs";
const STALE_MS = 60 * 60 * 1000; // vuelve a pedir los tipos cada hora
const POPULAR = ["USD", "EUR", "PEN", "MXN", "COP", "ARS", "CLP", "BRL", "GBP", "CAD", "JPY", "CNY"];
const DEFAULT_PREFS = { from: "USD", to: "PEN", favs: ["EUR", "MXN", "COP", "ARS", "CLP", "BRL"] };

const names = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["es"], { type: "currency" }) : null;
const nameOf = (code) => {
  try {
    return names?.of(code) ?? code;
  } catch {
    return code;
  }
};

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

// "1.234,5" | "1,234.5" | "1234,5" → 1234.5
function parseAmount(text) {
  let s = String(text).replace(/\s/g, "");
  if (!s) return 0;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const digitsFor = (v) => (v === 0 ? 2 : Math.abs(v) < 1 ? 4 : 2);
function fmt(value, code) {
  try {
    return new Intl.NumberFormat("es", { style: "currency", currency: code, currencyDisplay: "code", maximumFractionDigits: digitsFor(value), minimumFractionDigits: Math.min(2, digitsFor(value)) }).format(value);
  } catch {
    return `${value.toFixed(2)} ${code}`;
  }
}
const fmtRate = (v) => new Intl.NumberFormat("es", { maximumFractionDigits: v < 1 ? 6 : 4 }).format(v);
const fmtDate = (ms) =>
  new Intl.DateTimeFormat("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));

const fmtDay = (iso) =>
  new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const fmtUpdated = (data) =>
  data.precision === "day"
    ? new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(data.updated))
    : fmtDate(data.updated);

// Historial en memoria (por par) para no repetir peticiones al cambiar de moneda
const HISTORY_TTL = 6 * 60 * 60 * 1000;
const historyCache = new Map();

// Evolución de 30 días del par: una sola serie (línea de 2 px en el color de
// texto del tema), cruceta + lectura al pasar el puntero, resumen accesible.
const RANGES = [
  [7, "7D"],
  [30, "30D"],
  [90, "90D"],
  [365, "1A"],
];
const BIG_RANGES = [...RANGES, [1825, "5A"]];
const rangeName = (d) => (d === 1825 ? "5 años" : d === 365 ? "1 año" : `${d} días`);

// Reduce la serie a ~n puntos (conserva el primero y el último) para dibujar
function thin(points, n = 420) {
  if (points.length <= n) return points;
  const step = (points.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => points[Math.round(i * step)]);
}
const fmtDayYear = (iso) =>
  new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

function Trend({ from, to, textTheme, big = false }) {
  const [raw, setPoints] = useState(null); // null = cargando
  let points = raw;
  const [hover, setHover] = useState(null);
  const [days, setDays] = useState(30);

  useEffect(() => {
    setHover(null);
    if (from === to) return setPoints([]);
    const key = `${from}-${to}-${days}`;
    const hit = historyCache.get(key);
    if (hit && Date.now() - hit.t < HISTORY_TTL) return setPoints(hit.p);
    let alive = true;
    setPoints(null);
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/currency/history?from=${from}&to=${to}&days=${days}`);
        const j = await res.json();
        const p = res.ok && Array.isArray(j.points) ? j.points : [];
        historyCache.set(key, { t: Date.now(), p });
        if (alive) setPoints(p);
      } catch {
        if (alive) setPoints([]);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [from, to, days]);

  const rangeTabs = (
    <div className="flex gap-0.5" role="tablist" aria-label="Periodo">
      {(big ? BIG_RANGES : RANGES).map(([d, label]) => (
        <button
          key={d}
          type="button"
          role="tab"
          aria-selected={days === d}
          aria-label={rangeName(d)}
          onClick={() => setDays(d)}
          style={days === d ? { backgroundColor: textTheme, color: "black" } : undefined}
          className="rounded-[3px] px-1.5 py-0.5 font-bold opacity-80 transition-transform hover:opacity-100 active:scale-90"
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (points === null || points.length < 2) {
    return (
      <div className={`flex flex-1 flex-col rounded-[4px] bg-black/30 px-2 pb-1.5 pt-1 font-mono ${big ? "min-h-0 text-xs" : "min-h-[110px] text-[10px]"}`}>
        {rangeTabs}
        <div className={`mt-1 flex flex-1 items-center justify-center rounded-[3px] text-[11px] ${points === null ? "animate-pulse bg-white/5" : "opacity-50"}`}>
          {points === null ? "Cargando evolución…" : `Sin historial para ${from} → ${to}`}
        </div>
      </div>
    );
  }

  const W = 300;
  const H = big ? 120 : 60;
  const all = points;
  points = thin(all);
  const rates = points.map((p) => p.r);
  const min = Math.min(...rates);
  const max = Math.max(...rates);
  const span = max - min || max * 0.01 || 1;
  const x = (i) => (i / (points.length - 1)) * W;
  const y = (r) => H - 4 - ((r - min) / span) * (H - 8);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join(" ");
  const first = rates[0];
  const last = rates[rates.length - 1];
  const change = ((last - first) / first) * 100;
  const pct = `${change >= 0 ? "+" : "−"}${Math.abs(change).toLocaleString("es", { maximumFractionDigits: 2 })} %`;
  const cur = hover != null ? points[hover] : null;

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };

  const day = days > 365 ? fmtDayYear : fmtDay;
  return (
    <div className={`flex flex-1 flex-col rounded-[4px] bg-black/30 px-2 pb-1.5 pt-1 ${big ? "min-h-0 p-3" : "min-h-[110px]"}`}>
      <div className={`flex items-center justify-between gap-2 font-mono ${big ? "text-xs" : "text-[10px]"}`}>
        {big && (
          <span className="font-display text-sm font-bold">
            {from} → {to}
          </span>
        )}
        {rangeTabs}
        {cur ? (
          <span className="tabular-nums">
            {day(cur.d)} · <b>{fmtRate(cur.r)}</b> {to}
          </span>
        ) : (
          <span className="tabular-nums">
            <b>{change >= 0 ? "▲" : "▼"} {pct}</b>
            <span className="opacity-60">
              {" "}· mín {fmtRate(min)} · máx {fmtRate(max)}
            </span>
          </span>
        )}
      </div>
      <div
        role="img"
        aria-label={`Evolución de ${rangeName(days)} de ${from} a ${to}: de ${fmtRate(first)} a ${fmtRate(last)} (${pct}); mínimo ${fmtRate(min)}, máximo ${fmtRate(max)}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
        className={`relative mt-1 min-h-[50px] flex-1 touch-none cursor-crosshair ${big ? "ml-14 mt-3" : ""}`}
      >
        {big &&
          [max, (max + min) / 2, min].map((v, i) => (
            <span key={i} className="pointer-events-none absolute -left-14 w-12 -translate-y-1/2 text-right font-mono text-[10px] tabular-nums opacity-50" style={{ top: `${(y(v) / H) * 100}%` }}>
              {fmtRate(v)}
            </span>
          ))}
        {big && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            {[max, (max + min) / 2, min].map((v, i) => (
              <line key={i} x1="0" x2="100%" y1={`${(y(v) / H) * 100}%`} y2={`${(y(v) / H) * 100}%`} stroke="white" strokeOpacity="0.08" />
            ))}
          </svg>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <polygon points={`0,${H} ${line} ${W},${H}`} fill={textTheme} fillOpacity="0.1" />
          <polyline points={line} fill="none" stroke={textTheme} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {cur && (
            <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--ft-accent-2)" strokeOpacity="0.6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {cur && (
          <span
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-black"
            style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(cur.r) / H) * 100}%`, backgroundColor: "var(--ft-accent-2)" }}
          />
        )}
      </div>
      <div className={`flex justify-between font-mono opacity-40 ${big ? "ml-14 mt-1 text-[10px]" : "text-[9px]"}`}>
        {(big ? [0, 0.25, 0.5, 0.75, 1] : [0, 1]).map((f) => (
          <span key={f}>{day(points[Math.round(f * (points.length - 1))].d)}</span>
        ))}
      </div>
    </div>
  );
}

// Tabla de varias monedas a la vez: importe, tipo y variación (1 petición)
const tableCache = new Map();
function changeOver(series, days) {
  if (!series?.length) return null;
  const last = series[series.length - 1];
  const since = new Date(new Date(`${last.d}T12:00:00Z`).getTime() - days * 86400000).toISOString().slice(0, 10);
  const base = series.find((p) => p.d >= since);
  if (!base || base === last) return null;
  return ((last.r - base.r) / base.r) * 100;
}

function Spark({ series, textTheme }) {
  if (!series || series.length < 2) return <span className="opacity-30">—</span>;
  const pts = series.slice(-31);
  const rs = pts.map((p) => p.r);
  const min = Math.min(...rs);
  const span = Math.max(...rs) - min || 1;
  const line = pts.map((p, i) => `${((i / (pts.length - 1)) * 60).toFixed(1)},${(18 - ((p.r - min) / span) * 16).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 60 20" className="h-5 w-16" aria-hidden>
      <polyline points={line} fill="none" stroke={textTheme} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function RatesTable({ from, list, to, amount, rates, codes, convert, onPick, onRemove, onAdd, textTheme }) {
  const [series, setSeries] = useState(null);
  const key = `${from}|${[...list].sort().join(",")}`;
  useEffect(() => {
    if (!list.length) return setSeries({});
    const hit = tableCache.get(key);
    if (hit && Date.now() - hit.t < HISTORY_TTL) return setSeries(hit.s);
    let alive = true;
    setSeries(null);
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/currency/history?from=${from}&quotes=${list.join(",")}&days=365`);
        const j = await res.json();
        const s = res.ok && j.series ? j.series : {};
        tableCache.set(key, { t: Date.now(), s });
        if (alive) setSeries(s);
      } catch {
        if (alive) setSeries({});
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const pct = (v) =>
    v == null ? (
      <span className="opacity-30">—</span>
    ) : (
      <span className={v >= 0 ? "text-ft-ok" : "text-ft-danger"}>
        {v >= 0 ? "▲" : "▼"} {Math.abs(v).toLocaleString("es", { maximumFractionDigits: 2 })}%
      </span>
    );
  const addable = codes.filter((c) => c !== from && !list.includes(c));
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="ft-section-label !mb-0">
          {Number.isFinite(amount) ? new Intl.NumberFormat("es").format(amount) : "—"} {from} en otras monedas
        </span>
        <CurrencySelect value="" onChange={onAdd} codes={addable} label="Añadir moneda a la tabla" textTheme={textTheme} placeholder="+ Añadir" />
      </div>
      <div className="min-h-0 overflow-auto rounded-[4px] bg-black/30">
        <table className="w-full font-mono text-xs tabular-nums">
          <thead className="sticky top-0 bg-black/90 text-[10px] uppercase tracking-wider opacity-70">
            <tr>
              <th className="px-2 py-1.5 text-left font-normal">Moneda</th>
              <th className="px-2 py-1.5 text-right font-normal">Importe</th>
              <th className="px-2 py-1.5 text-right font-normal">1 {from} =</th>
              <th className="px-2 py-1.5 text-right font-normal">7D</th>
              <th className="px-2 py-1.5 text-right font-normal">30D</th>
              <th className="px-2 py-1.5 text-right font-normal">1A</th>
              <th className="px-2 py-1.5 font-normal">30 días</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const s = series?.[c];
              return (
                <tr
                  key={c}
                  onClick={() => onPick(c)}
                  style={{ outline: c === to ? `1px solid ${textTheme}` : undefined, outlineOffset: -1 }}
                  className="cursor-pointer border-t border-white/5 hover:bg-white/5"
                  title={`Ver ${nameOf(c)} en el gráfico`}
                >
                  <td className="px-2 py-1.5">
                    <b>{c}</b> <span className="font-display text-[11px] opacity-60">{nameOf(c)}</span>
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold">
                    {Number.isFinite(amount) ? new Intl.NumberFormat("es", { maximumFractionDigits: digitsFor(convert(amount, from, c)) }).format(convert(amount, from, c)) : "—"}
                  </td>
                  <td className="px-2 py-1.5 text-right opacity-80">{fmtRate(convert(1, from, c))}</td>
                  <td className="px-2 py-1.5 text-right">{series === null ? "…" : pct(changeOver(s, 7))}</td>
                  <td className="px-2 py-1.5 text-right">{series === null ? "…" : pct(changeOver(s, 30))}</td>
                  <td className="px-2 py-1.5 text-right">{series === null ? "…" : pct(changeOver(s, 365))}</td>
                  <td className="px-2 py-1">{series === null ? null : <Spark series={s} textTheme={textTheme} />}</td>
                  <td className="pr-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove(c);
                      }}
                      aria-label={`Quitar ${c} de la tabla`}
                      className="rounded p-0.5 opacity-50 hover:bg-white/10 hover:opacity-100"
                    >
                      <XIcon size={12} weight="bold" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <td colSpan={8} className="px-2 py-4 text-center opacity-50">
                  Añade monedas para compararlas
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[10px] opacity-40">Variación del tipo según bancos centrales (Frankfurter). Clic en una fila: verla en el gráfico.</p>
    </div>
  );
}

function CurrencySelect({ value, onChange, codes, label, textTheme, placeholder }) {
  const popular = POPULAR.filter((c) => codes.includes(c));
  const rest = codes.filter((c) => !POPULAR.includes(c));
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} style={{ color: textTheme, border: `1px solid ${textTheme}50` }} className={`h-10 shrink-0 bg-black/50 px-2 font-mono text-sm font-bold ${placeholder ? "h-8 w-[118px]" : "w-[88px]"}`}>
        {/* En el botón solo el código; el nombre se ve en la lista */}
        <SelectValue placeholder={placeholder}>{value || placeholder}</SelectValue>
      </SelectTrigger>
      <SelectContent style={{ color: textTheme, backgroundColor: "black", border: `1px solid ${textTheme}` }} className="max-h-72">
        {popular.map((c) => (
          <SelectItem key={c} value={c} textValue={`${c} ${nameOf(c)}`}>
            <span className="font-mono font-bold">{c}</span> <span className="opacity-60">· {nameOf(c)}</span>
          </SelectItem>
        ))}
        <SelectSeparator style={{ backgroundColor: `${textTheme}40` }} />
        {rest.map((c) => (
          <SelectItem key={c} value={c} textValue={`${c} ${nameOf(c)}`}>
            <span className="font-mono font-bold">{c}</span> <span className="opacity-60">· {nameOf(c)}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function CurrencyConverter({ theme, textTheme, expanded: expandedProp = false, onToggleExpand }) {
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const [data, setData] = useState(null); // { rates, updated, next, source, sourceUrl, fetchedAt }
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [amountText, setAmountText] = useState("100");

  const load = useCallback(async (force = false) => {
    const cached = read(RATES_KEY, null);
    if (cached?.rates) setData(cached);
    if (!force && cached?.fetchedAt && Date.now() - cached.fetchedAt < STALE_MS) return;
    setLoading(true);
    try {
      const res = await fetch("/api/currency");
      const j = await res.json();
      if (!res.ok || !j.rates) throw new Error(j.error || "Error al obtener los tipos");
      const next = { ...j, fetchedAt: Date.now() };
      setData(next);
      setOffline(false);
      try {
        localStorage.setItem(RATES_KEY, JSON.stringify(next));
      } catch {}
      if (force) toast.success("Tipos de cambio actualizados", { id: "fx" });
    } catch (e) {
      setOffline(true);
      if (!cached?.rates || force) toast.error(e.message || "No se pudieron obtener los tipos de cambio", { id: "fx" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setPrefs({ ...DEFAULT_PREFS, ...read(PREFS_KEY, {}) });
    load();
  }, [load]);

  const updatePrefs = (patch) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  const rates = data?.rates;
  const codes = useMemo(() => (rates ? Object.keys(rates).sort() : []), [rates]);
  const { from, to, favs } = prefs;
  const amount = parseAmount(amountText);
  const valid = rates?.[from] && rates?.[to];
  const convert = (value, a, b) => (value / rates[a]) * rates[b];
  const result = valid && Number.isFinite(amount) ? convert(amount, from, to) : null;
  const unit = valid ? convert(1, from, to) : null;
  const isFav = favs.includes(to);

  const swap = () => updatePrefs({ from: to, to: from });
  const toggleFav = () => updatePrefs({ favs: isFav ? favs.filter((c) => c !== to) : [...favs, to].slice(-12) });
  const copyResult = async () => {
    if (result == null) return;
    try {
      await navigator.clipboard.writeText(new Intl.NumberFormat("es", { maximumFractionDigits: digitsFor(result), useGrouping: false }).format(result));
      toast.success("Resultado copiado", { id: "fx-copy" });
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const field = { color: textTheme, border: `1px solid ${textTheme}50` };
  const btn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] transition-transform active:scale-90";

  return (
    <div style={{ border: `2px solid ${theme}`, color: textTheme, backgroundColor: `${theme}90` }} className="flex h-full flex-col overflow-hidden rounded-xl">
      <div style={{ backgroundColor: theme }} className="relative flex h-14 shrink-0 items-center justify-center px-2">
        <div className="ft-title text-xl font-bold uppercase">Divisas</div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          aria-label="Actualizar tipos de cambio"
          title="Actualizar tipos de cambio"
          className="absolute right-3 rounded-[3px] p-1.5 hover:bg-white/10 disabled:opacity-50 md:right-12"
        >
          <ArrowClockwiseIcon size={20} weight="bold" className={loading ? "animate-spin" : ""} />
        </button>
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar: gráfico grande y tabla de varias monedas"}
            className="absolute right-2 hidden rounded p-1.5 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>

      {!rates ? (
        <div className="flex flex-1 items-center justify-center p-4 text-center font-mono text-xs opacity-70">
          {loading ? "Cargando tipos de cambio…" : "No se pudieron cargar los tipos de cambio. Pulsa ↻ para reintentar."}
        </div>
      ) : (
        <div className={expanded ? "grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)] gap-4 p-3" : "flex min-h-0 flex-1 flex-col gap-2 p-3"}>
          <div className={expanded ? "flex min-h-0 flex-col gap-2" : "contents"}>
          {/* Importe y moneda de origen */}
          <div className="flex gap-2">
            <input
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              inputMode="decimal"
              aria-label="Importe"
              placeholder="0"
              style={field}
              className="h-10 min-w-0 flex-1 rounded-[4px] bg-black/50 px-3 font-mono text-lg font-bold tabular-nums outline-none focus:shadow-[0_0_12px_-4px_var(--ft-text)]"
            />
            <CurrencySelect value={from} onChange={(v) => updatePrefs({ from: v })} codes={codes} label="Moneda de origen" textTheme={textTheme} />
          </div>

          {/* Resultado y moneda de destino */}
          <div className="flex gap-2">
            <button type="button" onClick={swap} aria-label="Intercambiar monedas" title="Intercambiar" style={field} className={btn}>
              <ArrowsLeftRightIcon size={18} weight="bold" />
            </button>
            <button
              type="button"
              onClick={copyResult}
              title="Copiar resultado"
              aria-label="Copiar resultado"
              style={{ backgroundColor: `${textTheme}18`, border: `1px solid ${textTheme}` }}
              className="group flex h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-[4px] px-3 text-left"
            >
              <span className="truncate font-mono text-lg font-bold tabular-nums">
                {result == null ? "—" : fmt(result, to)}
              </span>
              <CopyIcon size={16} className="shrink-0 opacity-50 group-hover:opacity-100" />
            </button>
            <CurrencySelect value={to} onChange={(v) => updatePrefs({ to: v })} codes={codes} label="Moneda de destino" textTheme={textTheme} />
          </div>

          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
            <span className="truncate opacity-80">
              {unit != null && `1 ${from} = ${fmtRate(unit)} ${to}`}
              <span className="opacity-60"> · {nameOf(to)}</span>
            </span>
            <button type="button" onClick={toggleFav} aria-pressed={isFav} aria-label={isFav ? `Quitar ${to} de favoritas` : `Añadir ${to} a favoritas`} title={isFav ? "Quitar de favoritas" : "Añadir a favoritas"} className="shrink-0 rounded-[3px] p-1 hover:bg-white/10">
              <StarIcon size={16} weight={isFav ? "fill" : "regular"} />
            </button>
          </div>

          {!expanded && <Trend from={from} to={to} textTheme={textTheme} />}

          {/* Favoritas: el mismo importe en otras monedas */}
          {!expanded && (
          <>
          <div className="ft-section-label !mb-0">Favoritas</div>
          <div className="grid max-h-[104px] shrink-0 auto-rows-min grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 pt-1 sm:grid-cols-3">
            {favs.filter((c) => c !== from && rates[c]).length === 0 && (
              <p className="col-span-2 font-mono text-[11px] opacity-50">Marca monedas con ★ para verlas aquí</p>
            )}
            {favs
              .filter((c) => c !== from && rates[c])
              .map((c) => (
                <div key={c} className="group relative flex">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ to: c })}
                    title={`Convertir a ${nameOf(c)}`}
                    data-active={c === to}
                    style={{ border: `1px solid ${c === to ? textTheme : `${textTheme}30`}` }}
                    className="flex h-7 min-w-0 flex-1 items-center justify-between gap-2 rounded-[4px] bg-black/40 px-2 text-left font-mono text-xs"
                  >
                    <span className="font-bold">{c}</span>
                    <span className="truncate tabular-nums opacity-85">
                      {Number.isFinite(amount) ? new Intl.NumberFormat("es", { maximumFractionDigits: digitsFor(convert(amount, from, c)) }).format(convert(amount, from, c)) : "—"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ favs: favs.filter((x) => x !== c) })}
                    aria-label={`Quitar ${c} de favoritas`}
                    className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-black text-ft-ink/80 group-hover:flex"
                  >
                    <XIcon size={10} weight="bold" />
                  </button>
                </div>
              ))}
          </div>
          </>
          )}

          <p className={`font-mono text-[10px] opacity-50 ${expanded ? "mt-auto" : "truncate"}`} title="Tipos de referencia oficiales; cada fuente publica a su hora">
            {offline ? "Sin conexión · " : ""}Actualizado {fmtUpdated(data)} ·{" "}
            {data.source === "Frankfurter" ? "bancos centrales" : "tipo de referencia diario"} ·{" "}
            <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
              {data.source}
            </a>
          </p>
          </div>
          {expanded && (
            <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,auto)] gap-3">
              <Trend from={from} to={to} textTheme={textTheme} big />
              <div className="flex max-h-[46vh] min-h-0 flex-col">
                <RatesTable
                  from={from}
                  to={to}
                  list={favs.filter((c) => c !== from && rates[c])}
                  amount={amount}
                  rates={rates}
                  codes={codes}
                  convert={convert}
                  onPick={(c) => updatePrefs({ to: c })}
                  onRemove={(c) => updatePrefs({ favs: favs.filter((x) => x !== c) })}
                  onAdd={(c) => c && updatePrefs({ favs: [...favs.filter((x) => x !== c), c].slice(-16) })}
                  textTheme={textTheme}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
