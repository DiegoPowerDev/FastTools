"use client";
// Piezas de interfaz de las herramientas que nacieron en la app de escritorio (mismos nombres que allí,
// de donde viene su código) y el marco de sus tarjetas.
import { IconArrowsMaximize, IconArrowsMinimize } from "@tabler/icons-react";
import { useIsMobile } from "@/hooks/useIsMobile";
import "./estilos.css";

export const cx = (...c) => c.filter(Boolean).join(" ");

export function Btn({ variant = "ghost", size = "md", className, children, ...rest }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "ft-btn inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold uppercase tracking-wider",
        size === "sm" ? "h-7 px-2.5 text-[10px] max-md:h-9" : "h-9 px-3.5 text-[11px]",
        variant === "solid" && "ft-btn-solid",
        variant === "danger" && "ft-btn-danger",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Segmented({ value, onChange, options, label, size = "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="ft-seg ft-noscrollbar w-fit max-w-full overflow-x-auto">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx("ft-seg-item shrink-0 whitespace-nowrap", size === "sm" ? "h-6 px-2 text-[10px] max-md:h-8" : "h-8 px-3 text-[11px]", on && "is-on")}
          >
            {on && <span className="ft-seg-pill" />}
            <span className="relative z-10">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const Input = ({ className, ...rest }) => <input {...rest} className={cx("ft-input h-9 w-full px-3 text-sm", className)} />;

export const Area = ({ className, ...rest }) => (
  <textarea spellCheck={false} {...rest} className={cx("ft-input w-full resize-none p-3 text-[13px] leading-relaxed", className)} />
);

export const Label = ({ children, right }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="ft-label">{children}</span>
    {right}
  </div>
);

export const Pulse = ({ tone = "ok" }) => <span className={cx("ft-pulse", `tone-${tone}`)} aria-hidden />;

// Tarjeta: título y botón de ampliar. En móvil el contenido tiene un alto mínimo y se desplaza
export function Marco({ titulo, theme, textTheme, expanded, onToggleExpand, children: Contenido }) {
  const movil = useIsMobile();
  const grande = expanded && !movil;
  return (
    <div style={{ border: `2px solid ${theme}`, backgroundColor: `${theme}90` }} className="ft-esc flex h-full flex-col overflow-hidden rounded-xl text-ft-ink">
      <div style={{ backgroundColor: theme, color: textTheme }} className="relative flex h-14 shrink-0 items-center justify-center px-2">
        <div className="ft-title text-xl font-bold uppercase">{titulo}</div>
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={grande ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={grande ? "Reducir" : "Ampliar"}
            className="absolute right-2 hidden rounded p-1.5 hover:opacity-80 active:scale-110 md:block"
          >
            {grande ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="h-full max-md:min-h-[680px]">
          <Contenido expanded={grande} />
        </div>
      </div>
    </div>
  );
}

export const Stat = ({ label, value, sub }) => (
  <div className="ft-stat">
    <span className="ft-label">{label}</span>
    <span className="font-mono text-lg font-semibold leading-tight text-ft-ink">{value}</span>
    {sub && <span className="font-mono text-[10px] text-ft-muted">{sub}</span>}
  </div>
);

// Anillo de progreso (0..1). Sin filtros ni brillos: puede haber un video detrás
export function Ring({ value, size = 140, stroke = 10, children }) {
  const r = (size - stroke) / 2 - 6;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  const centro = { cx: size / 2, cy: size / 2, r, fill: "none", stroke: "var(--ft-text)", strokeWidth: stroke };
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        {Array.from({ length: 48 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2;
          const r1 = size / 2 - 2;
          const r2 = r1 - (i % 4 === 0 ? 5 : 3);
          const p = (n) => size / 2 + n;
          return <line key={i} x1={p(Math.cos(a) * r1)} y1={p(Math.sin(a) * r1)} x2={p(Math.cos(a) * r2)} y2={p(Math.sin(a) * r2)} stroke="var(--ft-text)" strokeOpacity={i / 48 <= v ? 0.85 : 0.18} />;
        })}
        <circle {...centro} strokeOpacity={0.12} />
        <circle {...centro} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} opacity={v > 0 ? 1 : 0} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}
