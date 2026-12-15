"use client";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { usePageStore } from "@/store/PageStore";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragOverlay,
  useDroppable,
  rectIntersection,
  pointerWithin,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  horizontalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TOOL_NAMES } from "@/lib/tools";
import { ToolGlyph } from "./ToolIcons";
import {
  IconRocket,
  IconCloud,
  IconSettings,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import MenuSettingsBasic from "../menuSettings/MenuSettingsBasic";
import MobileShell from "./MobileShell";
import { useIsMobile } from "@/hooks/useIsMobile";
import { SquaresFourIcon, CloudArrowUpIcon } from "@phosphor-icons/react";

// === Sortable Button ===
function SortableButton({ id, label, theme, textTheme, area, onToggle, big = false }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const [open, setOpen] = useState(false);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    backgroundColor: theme,
    color: textTheme,
    opacity: isDragging ? 0.5 : 1,
  };

  const button = (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      aria-label={`${area === "headerArea" ? "Agregar" : "Ocultar"} ${TOOL_NAMES[label] ?? label}`}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle?.();
        }
      }}
      className={`ft-tool relative ${big ? "h-[62px] w-[62px]" : "h-14 w-14"} p-1 flex justify-center items-center cursor-grab active:cursor-grabbing touch-none ${
        label === "recorder" || label === "colorpicker"
          ? big ? "hidden" : "sm:flex hidden"
          : ""
      }`}
    >
      <ToolGlyph label={label} />
    </div>
  );

  // En el panel móvil no hay tooltip: en táctil se quedaría abierto
  if (big) return button;

  return (
    <TooltipProvider delayDuration={1}>
      <Tooltip open={open} onOpenChange={(v) => setOpen(v)}>
        <TooltipTrigger asChild>
          <div
            onPointerEnter={() => setOpen(true)}
            onPointerLeave={() => {
              setTimeout(() => setOpen(false), 0);
            }}
          >
            {button}{" "}
          </div>
        </TooltipTrigger>

        <TooltipContent onPointerEnter={() => setOpen(false)}>
          <p className="select-none uppercase">{TOOL_NAMES[label] ?? label}</p>
          <p className="select-none font-mono text-[10px] normal-case opacity-60">
            {area === "headerArea" ? "Clic para agregar" : "Clic para ocultar"} · arrastra para reordenar
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// === Button Overlay (para DragOverlay) ===
function ButtonOverlay({ label, theme, textTheme }) {
  return (
    <div
      style={{
        backgroundColor: theme,
        color: textTheme,
      }}
      className="ft-tool ft-tool-lifted relative h-14 w-14 p-1 flex justify-center items-center cursor-grabbing"
    >
      <ToolGlyph label={label} />
    </div>
  );
}

// === Droppable Area ===
function DroppableArea({ id, items, theme, textTheme, hint = false, onToggle, big = false }) {
  const { setNodeRef, isOver } = useDroppable({
    id,
    data: {
      type: "container",
      containerId: id,
    },
  });

  return (
    <div
      ref={setNodeRef}
      data-over={isOver}
      className={`ft-drop ${hint ? "ft-hint-pulse" : ""} flex flex-wrap gap-2 justify-center items-center min-h-[60px] transition-colors ${big ? "px-1" : "px-4"} py-2`}
      style={{
        borderRadius: "8px",
        width: "100%",
        backgroundColor: isOver
          ? id != "headerArea"
            ? `${theme}40`
            : `${textTheme}40`
          : "transparent",
      }}
    >
      <SortableContext
        id={id}
        items={items.map((i) => i.id)}
        strategy={horizontalListSortingStrategy}
      >
        {items.map((t) => (
          <SortableButton
            key={t.id}
            {...t}
            area={id}
            onToggle={() => onToggle?.(t.id, id)}
            big={big}
            theme={theme}
            textTheme={textTheme}
          />
        ))}
      </SortableContext>
    </div>
  );
}

export default function Toolbar() {
  const {
    colors,
    theme,
    setAuthenticate,
    textTheme,
    headerArea,
    toolbarArea,
    moveButton,
    tabs,
    setTabs,
    setHeaderArea,
    setToolbarArea,
    setTheme,
    setTextTheme,
    setBackground,
    mobileBackground,
    setMobileBackground,
    background,
    onboarded,
  } = usePageStore();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    // En táctil: toque = activar/desactivar, mantener pulsado = arrastrar para reordenar
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 8,
      },
    })
  );
  const [mounted, setMounted] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const isMobile = useIsMobile();

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const activeItem = activeId
    ? [...headerArea, ...toolbarArea].find((item) => item.id === activeId)
    : null;

  // Estrategia de detección de colisión personalizada
  const customCollisionDetection = (args) => {
    // Primero intenta detectar colisiones con elementos dentro de las áreas (más preciso)
    const pointerCollisions = pointerWithin(args);

    if (pointerCollisions.length > 0) {
      // Filtra solo las colisiones con botones o contenedores
      const validCollisions = pointerCollisions.filter((collision) => {
        const id = collision.id;
        return (
          id === "headerArea" ||
          id === "toolbarArea" ||
          headerArea.some((item) => item.id === id) ||
          toolbarArea.some((item) => item.id === id)
        );
      });

      if (validCollisions.length > 0) {
        return validCollisions;
      }
    }

    // Si no hay colisión directa, usa intersección de rectángulos
    const intersectionCollisions = rectIntersection(args);

    if (intersectionCollisions.length > 0) {
      // Filtra solo colisiones válidas
      const validCollisions = intersectionCollisions.filter((collision) => {
        const id = collision.id;
        return (
          id === "headerArea" ||
          id === "toolbarArea" ||
          headerArea.some((item) => item.id === id) ||
          toolbarArea.some((item) => item.id === id)
        );
      });

      return validCollisions;
    }

    return [];
  };

  const handleDragStart = (event) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    // Determinar área de origen
    const isFromHeader = headerArea.some((b) => b.id === activeId);
    const from = isFromHeader ? "headerArea" : "toolbarArea";

    // Determinar área de destino
    let to = null;

    // Si overId es el ID de un área droppable
    if (overId === "headerArea" || overId === "toolbarArea") {
      to = overId;
    }
    // Si overId es el ID de un botón
    else if (toolbarArea.some((b) => b.id === overId)) {
      to = "toolbarArea";
    } else if (headerArea.some((b) => b.id === overId)) {
      to = "headerArea";
    }

    if (!to) return;

    // Mismo contenedor: reordenar
    if (from === to && activeId !== overId) {
      const sourceItems = from === "headerArea" ? headerArea : toolbarArea;
      const setter = from === "headerArea" ? setHeaderArea : setToolbarArea;

      const oldIndex = sourceItems.findIndex((item) => item.id === activeId);
      const newIndex = sourceItems.findIndex((item) => item.id === overId);

      if (oldIndex !== -1 && newIndex !== -1) {
        setter(arrayMove(sourceItems, oldIndex, newIndex));
      }
    }
    // Diferente contenedor: mover
    else if (from !== to) {
      moveButton(activeId, from, to);
    }
  };

  // Un clic activa (header → barra) o desactiva (barra → header) la herramienta
  const toggleTool = (id, from) => {
    moveButton(id, from, from === "headerArea" ? "toolbarArea" : "headerArea");
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  // Contenido del diálogo de configuración (mismo en escritorio y móvil)
  const settingsContent = (
    <DialogContent
      style={{ color: textTheme }}
      className="w-full bg-black border-white border-2 max-h-[90dvh] overflow-y-auto overscroll-contain"
    >
      <DialogHeader>
        <DialogTitle className="flex justify-center items-center font-bold">
          CONFIGURACIÓN
        </DialogTitle>
        <DialogDescription></DialogDescription>
      </DialogHeader>
      <MenuSettingsBasic
        setMobileBackground={setMobileBackground}
        mobileBackground={mobileBackground}
        setBackground={setBackground}
        background={background}
        textTheme={textTheme}
        theme={theme}
        colors={colors}
        setTheme={setTheme}
        setTextTheme={setTextTheme}
      />
    </DialogContent>
  );

  return (
    <DndContext
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
      sensors={sensors}
      collisionDetection={customCollisionDetection}
    >
      {isMobile ? (
        <MobileShell
          toolbarArea={toolbarArea}
          headerArea={headerArea}
          hint={!onboarded}
          renderArea={(id) => (
            <DroppableArea
              id={id}
              items={id === "headerArea" ? headerArea : toolbarArea}
              theme={theme}
              textTheme={textTheme}
              onToggle={toggleTool}
              big
            />
          )}
          settings={settingsContent}
          navItems={[
            {
              label: "Panel",
              icon: SquaresFourIcon,
              active: true,
              onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }),
            },
            {
              label: "Entrar",
              icon: CloudArrowUpIcon,
              active: false,
              onClick: () => setAuthenticate(true),
            },
          ]}
        />
      ) : (
        <>
        {/* HEADER AREA */}
        {tabs.header && (
          <div
            style={{
              backgroundColor: theme,
              color: textTheme,
            }}
            className="w-screen flex h-full items-center justify-center "
          >
            <AnimatePresence mode="popLayout">
              <div
                className="w-full h-full flex items-center justify-center"
                key="headerBar"
              >
                <div className="w-24 flex h-full items-center justify-center p-2">
                  <Dialog>
                    <DialogTrigger aria-label="Configuración">
                      <motion.div
                        layout
                        whileHover={{
                          rotate: [0, 360],
                        }}
                        transition={{
                          duration: 1.5,
                          ease: "linear",
                          repeat: Infinity,
                          repeatType: "loop",
                        }}
                      >
                        <IconSettings size={60} />
                      </motion.div>
                    </DialogTrigger>
                    {settingsContent}
                  </Dialog>
                </div>
                <motion.div
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{
                    layout: { type: "spring", stiffness: 300, damping: 25 },
                    duration: 0.4,
                    ease: "easeInOut",
                  }}
                  className="w-screen flex flex-col items-center justify-center "
                >
                  <span
                    style={{ textShadow: `0 0 15px  ${textTheme}` }}
                    data-text="FAST TOOLS"
                    className="ft-logo text-5xl font-bold text-center"
                  >
                    FAST TOOLS
                  </span>

                  <DroppableArea
                    id="headerArea"
                    items={headerArea}
                    theme={theme}
                    textTheme={textTheme}
                    onToggle={toggleTool}
                    hint={!onboarded}
                  />
                </motion.div>{" "}
                <div className="w-24 flex h-full items-center justify-center p-2"></div>
              </div>
            </AnimatePresence>
          </div>
        )}

        {/* TOOLBAR AREA */}
        <div className=" w-screen flex justify-center items-center gap-2 py-2 px-8">
          <div
            style={{
              boxShadow: `0 0 15px 5px ${textTheme}`,
              backgroundColor: theme,
              color: textTheme,
            }}
            onClick={() => {
              setTabs("header");
            }}
            className={`h-14 w-14 p-2 rounded flex-shrink-0 ${
              tabs.header ? "opacity-70" : ""
            }`}
          >
            <IconRocket size={40} />
          </div>
          <div className="flex-1">
            <DroppableArea
              id="toolbarArea"
              items={toolbarArea}
              theme={theme}
              textTheme={textTheme}
              onToggle={toggleTool}
            />
          </div>
          <div
            onClick={() => {
              setAuthenticate(true);
            }}
            role="button"
            tabIndex={0}
            aria-label="Iniciar sesión para sincronizar"
            title="Inicia sesión para sincronizar entre dispositivos"
            onKeyDown={(e) => e.key === "Enter" && setAuthenticate(true)}
            className="group flex items-center gap-2 pr-4 cursor-pointer"
          >
            <span
              style={{ color: textTheme }}
              className="hidden lg:inline font-mono text-xs uppercase tracking-widest opacity-0 -translate-x-1 group-hover:opacity-80 group-hover:translate-x-0 transition-all duration-300"
            >
              Iniciar sesión
            </span>
            <IconCloud
              color={textTheme}
              size={40}
              className="group-hover:scale-110 transition-transform duration-300"
            />
          </div>
        </div>
        </>
      )}

      {/* DragOverlay para mostrar el botón mientras se arrastra */}
      <DragOverlay>
        {activeItem ? (
          <ButtonOverlay
            label={activeItem.label}
            theme={theme}
            textTheme={textTheme}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
