"use client";
// Interfaz móvil (por debajo de `md`), común a visitante y cuenta:
// - barra superior fija: logo, ajustes y acción (salir); debajo, accesos
//   rápidos a las herramientas activas;
// - navegación inferior al alcance del pulgar;
// - panel deslizable "Herramientas": toque = activar / quitar,
//   mantener pulsada una activa = arrastrar para reordenar (dnd-kit);
//   las disponibles se agrupan por categoría y no se arrastran.
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { GearSixIcon, XIcon, ToolboxIcon } from "@phosphor-icons/react";
import { TOOL_NAMES } from "@/lib/tools";
import { ToolIcon, TOOL_SHORT } from "./ToolIcons";
import FastLogo from "./FastLogo";

// Herramientas que no funcionan en móvil (necesitan capturar la pantalla)
export const MOBILE_HIDDEN = new Set(["recorder", "colorpicker"]);

export const toolAnchorId = (label) => `ft-tool-${label}`;

function jumpTo(label) {
  document
    .getElementById(toolAnchorId(label))
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function NavItem({ icon: Icon, label, active, onClick, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active ? "true" : "false"}
      aria-current={active ? "page" : undefined}
      className="ft-mnav-item"
    >
      <span className="relative">
        <Icon size={26} weight={active ? "fill" : "duotone"} aria-hidden />
        {badge > 0 && <span className="ft-mbadge">{badge}</span>}
      </span>
      {label}
    </button>
  );
}

/**
 * @param renderArea  (id: "toolbarArea" | "headerArea") => nodo DroppableArea
 * @param settings    <DialogContent> de configuración
 * @param topAction   { label, icon, onClick } botón a la derecha de ajustes
 * @param navItems    [{ key, label, icon, onClick, active }] (2: izquierda y derecha)
 * @param center      nodo opcional bajo el logo (p. ej. el reloj de la agenda)
 * @param showRail    muestra los accesos rápidos a herramientas
 */
export default function MobileShell({
  toolbarArea,
  headerArea,
  renderArea,
  settings,
  topAction,
  navItems = [],
  center,
  showRail = true,
  onOpenTools,
  hint = false,
  textTheme,
}) {
  const [open, setOpen] = useState(false);

  const active = toolbarArea.filter((t) => !MOBILE_HIDDEN.has(t.label));
  const available = headerArea.filter((t) => !MOBILE_HIDDEN.has(t.label));
  const rail = showRail && active.length > 1;

  // Escape cierra el panel; el fondo no se desplaza mientras está abierto
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const [left, right] = navItems;
  const TopIcon = topAction?.icon;

  return (
    <>
      {/* ===== Barra superior ===== */}
      <header className="ft-mbar fixed inset-x-0 top-0 z-40">
        <div className="flex h-14 items-center gap-2 px-3">
          <FastLogo
            textTheme={textTheme}
            className="text-2xl font-bold leading-none whitespace-nowrap"
          />
          <div className="flex min-w-0 flex-1 justify-center">{center}</div>
          <Dialog>
            <DialogTrigger aria-label="Configuración" className="ft-mbtn">
              <GearSixIcon size={24} weight="duotone" aria-hidden />
            </DialogTrigger>
            {settings}
          </Dialog>
          {topAction && (
            <button
              type="button"
              aria-label={topAction.label}
              title={topAction.label}
              onClick={topAction.onClick}
              className="ft-mbtn"
            >
              <TopIcon size={24} weight="duotone" aria-hidden />
            </button>
          )}
        </div>

        {rail && (
          <nav
            aria-label="Ir a una herramienta"
            className="ft-noscrollbar flex h-10 items-start gap-2 overflow-x-auto px-3"
          >
            {active.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => jumpTo(t.label)}
                aria-label={`Ir a ${TOOL_NAMES[t.label] ?? t.label}`}
                className="ft-chip ft-mchip shrink-0"
              >
                <ToolIcon label={t.label} size={16} />
                {TOOL_SHORT[t.label] ?? t.label}
              </button>
            ))}
          </nav>
        )}
      </header>
      {/* Reserva el alto de la barra fija */}
      <div aria-hidden className={rail ? "h-24" : "h-14"} />

      {/* ===== Navegación inferior ===== */}
      <nav aria-label="Navegación" className="ft-mbar ft-mbar-bottom fixed inset-x-0 bottom-0 z-40">
        <div className="grid h-16 grid-cols-3 items-stretch">
          {left ? <NavItem {...left} /> : <span />}
          <div className="flex items-start justify-center">
            <button
              type="button"
              onClick={() => {
                onOpenTools?.();
                setOpen(true);
              }}
              aria-label="Gestionar herramientas"
              aria-expanded={open}
              className={`ft-mnav-main ${hint ? "ft-mnav-hint" : ""}`}
            >
              <ToolboxIcon size={28} weight="duotone" aria-hidden />
              <span className="font-mono text-[9px] font-bold uppercase tracking-widest">
                Herramientas
              </span>
              {active.length > 0 && <span className="ft-mbadge">{active.length}</span>}
            </button>
          </div>
          {right ? <NavItem {...right} /> : <span />}
        </div>
      </nav>

      {/* ===== Panel de herramientas ===== */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="ft-sheet-bg"
              aria-hidden
              className="fixed inset-0 z-[45] bg-black/75"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setOpen(false)}
            />
            <motion.section
              key="ft-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Herramientas"
              className="ft-panel ft-sheet fixed inset-x-0 bottom-0 z-[46] flex max-h-[85dvh] flex-col"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "tween", duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <div className="flex items-center justify-between px-4 pt-5">
                <h2 className="ft-title">HERRAMIENTAS</h2>
                <button
                  type="button"
                  aria-label="Cerrar"
                  onClick={() => setOpen(false)}
                  className="ft-mbtn"
                >
                  <XIcon size={22} weight="bold" aria-hidden />
                </button>
              </div>
              <p className="px-4 pt-1 font-mono text-[11px] text-white/60">
                Toca para activar o quitar · mantén pulsada una activa para reordenar
              </p>

              <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
                <div className="ft-section-label">En tu panel · {active.length}</div>
                {renderArea("toolbarArea")}
                {active.length === 0 && (
                  <p className="pt-2 text-center font-mono text-[11px] text-white/50">
                    Toca una herramienta de abajo para añadirla
                  </p>
                )}

                <div className="ft-section-label mt-6">Disponibles · {available.length}</div>
                {renderArea("headerArea")}
                {available.length === 0 && (
                  <p className="pt-2 text-center font-mono text-[11px] text-white/50">
                    Ya tienes todas activas
                  </p>
                )}

                <a
                  href="https://diegotorres-portfoliodev.vercel.app"
                  className="mt-8 block text-center font-mono text-[10px] uppercase tracking-widest text-white/40"
                >
                  Diseñado y desarrollado por Diego Torres
                </a>
              </div>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
