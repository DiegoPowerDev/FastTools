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

import { fireStore, useFireStore } from "@/store/fireStore";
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
  IconDoor,
  IconSettings,
  IconTools,
} from "@tabler/icons-react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import MenuSettings from "../menuSettings/MenuSettings";
import { logout } from "@/firebase/auth";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { useClock } from "@/hooks/useClock";
import { cn } from "@/lib/utils";
import {
  CalendarClock,
} from "lucide-react";
import { Button } from "../ui/button";
import MobileShell from "./MobileShell";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  SquaresFourIcon,
  CalendarCheckIcon,
  SignOutIcon,
} from "@phosphor-icons/react";

// === Reloj (aislado para que solo este texto se actualice cada segundo) ===
function HudClock() {
  const time = useClock(1000);
  const pad = (v) => String(v).padStart(2, "0");
  return (
    <span className="font-mono tabular-nums">
      {pad(time.getHours())}:{pad(time.getMinutes())}:{pad(time.getSeconds())}
    </span>
  );
}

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
    opacity: isDragging ? 0 : 1,
  };

  const button = (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      aria-label={`${area === "headerArea" ? "Agregar" : "Ocultar"} ${TOOL_NAMES[label] ?? label}`}
      title=""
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
            {button}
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
        color: textTheme,
        backgroundColor: theme,
      }}
      className="ft-tool ft-tool-lifted relative h-14 w-14 flex justify-center items-center cursor-grabbing"
    >
      <ToolGlyph label={label} />
    </div>
  );
}

// === Droppable Area ===
function DroppableArea({ id, items, theme, textTheme, onToggle, big = false }) {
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
      className={`ft-drop flex flex-wrap gap-2 justify-center items-center min-h-[60px] transition-colors ${big ? "px-1" : "px-4"} py-2`}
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

export default function FireToolBar() {
  const {
    theme,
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
    background,
    mobileBackground,
    setMobileBackground,
    images,
    setImages,
    setMode,
    mode,
  } = useFireStore();
  const router = useRouter();
  const getOut = () => {
    // fireStore.getState().resetStore(); NO SE PORQUE LO PUSE INICIALMENTE, VERIFICAR!
    logout();
    toast.success("Sesión cerrada");
    router.push("/");
  };
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 8,
      },
    }),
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
      style={{
        color: textTheme,
        border: `1px solid ${textTheme}`,
        backgroundColor: theme,
      }}
      className="w-full bg-black border-white border-2 p-2 md:p-4 max-h-[90dvh] overflow-y-auto overscroll-contain"
    >
      <DialogHeader>
        <DialogTitle className="flex justify-center items-center font-bold">
          CONFIGURACIÓN
        </DialogTitle>
        <DialogDescription></DialogDescription>
      </DialogHeader>
      <MenuSettings
        setBackground={setBackground}
        background={background}
        textTheme={textTheme}
        theme={theme}
        setTheme={setTheme}
        setTextTheme={setTextTheme}
        mobileBackground={mobileBackground}
        setMobileBackground={setMobileBackground}
        images={images}
        setImages={setImages}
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
          showRail={mode === "tools"}
          onOpenTools={() => setMode("tools")}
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
          topAction={{ label: "Cerrar sesión", icon: SignOutIcon, onClick: getOut }}
          center={
            mode === "schedule" && (
              <span className="font-mono text-sm font-bold tabular-nums">
                <HudClock />
              </span>
            )
          }
          navItems={[
            {
              label: "Panel",
              icon: SquaresFourIcon,
              active: mode === "tools",
              onClick: () => setMode("tools"),
            },
            {
              label: "Agenda",
              icon: CalendarCheckIcon,
              active: mode === "schedule",
              onClick: () => setMode("schedule"),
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
            <div
              className="w-full h-full flex items-center justify-between"
              key="headerBar"
            >
              <div className="w-24 flex h-full items-center justify-center p-2">
                <Dialog>
                  <DialogTrigger aria-label="Configuración">
                    <motion.div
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
              <div
                initial={{ opacity: 0, scale: 0.9 }}
                className="w-full flex flex-col items-center justify-center "
              >
                <span
                  style={{ textShadow: `0 0 20px ${textTheme}` }}
                  data-text="FAST TOOLS"
                  className="ft-logo text-5xl font-bold text-center"
                >
                  FAST TOOLS
                </span>
                {mode === "tools" && (
                  <DroppableArea
                    id="headerArea"
                    items={headerArea}
                    theme={theme}
                    textTheme={textTheme}
                    onToggle={toggleTool}
                  />
                )}
              </div>

              <div
                className=" flex items-center justify-center h-full hover:scale-125 duration-300 p-8"
                onClick={() => {
                  getOut();
                }}
              >
                <IconDoor color={textTheme} size={40} />
              </div>
            </div>
          </div>
        )}

        {/* TOOLBAR AREA */}
        <div
          className={cn(
            "",
            `w-screen flex flex-row justify-between items-center gap-2 min-h-20 px-4 md:px-8`,
          )}
        >
          <div className={cn("flex  justify-end  gap-4")}>
            <div
              style={{
                boxShadow: `0 0 15px 5px ${textTheme}`,
                backgroundColor: theme,
                color: textTheme,
              }}
              onClick={() => {
                setTabs("header");
              }}
              className={`h-14 cursor-pointer w-14 p-2 rounded flex-shrink-0   }`}
            >
              <IconRocket size={40} />
            </div>
          </div>

          {mode === "tools" ? (
            <DroppableArea
              id="toolbarArea"
              items={toolbarArea}
              theme={theme}
              textTheme={textTheme}
              onToggle={toggleTool}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="flex items-center justify-center">
                <span
                  style={{
                    color: textTheme,
                    backgroundColor: theme,
                    boxShadow: `0 0 15px 5px ${textTheme}`,
                  }}
                  className="p-2 w-40 md:w-60 rounded inline-flex items-center justify-center text-3xl md:text-5xl font-bold"
                >
                  <HudClock />
                </span>
              </div>
            </div>
          )}

          <div
            className={cn(
              mode === "tools" && "flex-col md:flex-row",
              "flex  justify-end cursor-pointer gap-2 md:gap-4",
            )}
          >
            <div
              onClick={() => setMode("tools")}
              title="Herramientas"
              style={{
                boxShadow: mode === "tools" && `0 0 15px 5px ${textTheme}`,
                backgroundColor: theme,
                color: textTheme,
              }}
              className={`h-14 w-14 p-2 rounded flex-shrink-0}`}
            >
              <IconTools color={textTheme} size={40} />
            </div>
            <div
              onClick={() => setMode("schedule")}
              title="Agenda de tareas"
              style={{
                boxShadow: mode === "schedule" && `0 0 15px 5px ${textTheme}`,
                backgroundColor: theme,
                color: textTheme,
              }}
              className={`h-14 w-14 p-2 rounded flex-shrink-0}`}
            >
              <CalendarClock color={textTheme} size={40} />
            </div>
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
