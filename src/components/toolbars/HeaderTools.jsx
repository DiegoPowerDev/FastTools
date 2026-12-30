"use client";
// Header de herramientas con huecos fijos, común a visitante y cuenta.
// Las herramientas se reparten en 3 grupos (izquierda, derecha y abajo del
// logo) y cada una tiene siempre su lugar: un clic la activa o la oculta.
// Si está activa, su hueco queda como "fantasma". Solo las activas (barra)
// se arrastran para reordenar. No se toca el orden guardado de headerArea:
// la distribución se calcula al mostrar.
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TOOL_NAMES } from "@/lib/tools";
import { cn } from "@/lib/utils";
import { ToolGlyph } from "./ToolIcons";
import { MOBILE_HIDDEN } from "./MobileShell";

export const TOOL_GROUPS = [
  {
    key: "left",
    title: "Productividad",
    labels: ["notes", "voice", "links", "calculator", "currency", "vault", "pdf", "contacts", "timer"],
  },
  {
    key: "right",
    title: "Diseño",
    labels: ["colors", "colorpicker", "gradients", "conversor", "editor", "bgremove"],
  },
  {
    key: "bottom",
    title: "Desarrollo y medios",
    labels: ["apiTester", "webhooks", "datos", "jwt", "webanalyzer", "qr", "studio", "videoTrimmer", "speed"],
  },
];
const GROUPED = new Set(TOOL_GROUPS.flatMap((g) => g.labels));

// Ubica cada herramienta existente (en este modo) en su hueco fijo.
// Una herramienta nueva sin grupo va al final del grupo de abajo.
export function groupTools(headerArea = [], toolbarArea = []) {
  const byLabel = new Map();
  headerArea.forEach((t) => t?.label && byLabel.set(t.label, { ...t, area: "headerArea" }));
  toolbarArea.forEach((t) => t?.label && byLabel.set(t.label, { ...t, area: "toolbarArea" }));
  const extra = [...byLabel.keys()].filter((l) => !GROUPED.has(l));
  return TOOL_GROUPS.map((g) => ({
    ...g,
    tools: [...g.labels, ...(g.key === "bottom" ? extra : [])]
      .map((l) => byLabel.get(l))
      .filter(Boolean),
  }));
}

function SlotButton({ tool, onToggle, big = false }) {
  const active = tool.area === "toolbarArea";
  const name = TOOL_NAMES[tool.label] ?? tool.label;
  const button = (
    <button
      type="button"
      onClick={() => onToggle(tool.id, tool.area)}
      aria-pressed={active}
      aria-label={`${active ? "Ocultar" : "Agregar"} ${name}`}
      data-active={active}
      className={cn(
        "ft-tool ft-slot relative flex shrink-0 items-center justify-center p-1",
        big ? "h-[62px] w-[62px]" : "h-11 w-11 lg:h-14 lg:w-14",
      )}
    >
      <ToolGlyph label={tool.label} />
    </button>
  );
  // En móvil no hay tooltip: en táctil se quedaría abierto
  if (big) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>
        <p className="select-none uppercase">{name}</p>
        <p className="select-none font-mono text-[10px] normal-case opacity-60">
          {active ? "En tu panel · clic para ocultar" : "Clic para agregar"}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

function Group({ group, onToggle, align = "center", gridClass }) {
  if (!group?.tools.length) return null;
  return (
    <div
      role="group"
      aria-label={group.title}
      className={cn(
        "flex flex-col gap-1.5",
        align === "end" ? "items-end" : align === "start" ? "items-start" : "items-center",
      )}
    >
      <span className="ft-group-label">{group.title}</span>
      <div className={gridClass}>
        {group.tools.map((t) => (
          <SlotButton key={t.id} tool={t} onToggle={onToggle} />
        ))}
      </div>
    </div>
  );
}

/** Centro del header en escritorio: [izquierda] [logo + abajo] [derecha] */
export default function HeaderTools({
  headerArea,
  toolbarArea,
  onToggle,
  logo,
  showTools = true,
  hint = false,
}) {
  if (!showTools) {
    return <div className="flex w-full items-center justify-center py-3">{logo}</div>;
  }
  const [left, right, bottom] = groupTools(headerArea, toolbarArea);
  // Con muchas herramientas, más columnas en pantallas anchas: el header no crece
  const side = (g) => `grid grid-cols-[repeat(2,auto)] gap-1.5 lg:grid-cols-[repeat(3,auto)] xl:gap-2 ${g.tools.length > 8 ? "xl:grid-cols-[repeat(5,auto)]" : g.tools.length > 6 ? "xl:grid-cols-[repeat(4,auto)]" : ""}`;
  return (
    <TooltipProvider delayDuration={150}>
      <div
        className={cn(
          "flex w-full items-center justify-center gap-5 py-3 lg:gap-10",
          hint && "ft-hint-pulse",
        )}
      >
        <Group group={left} onToggle={onToggle} align="end" gridClass={side(left)} />
        <div className="flex flex-col items-center gap-3">
          {logo}
          <Group
            group={bottom}
            onToggle={onToggle}
            gridClass="flex flex-wrap justify-center gap-1.5 lg:gap-2"
          />
        </div>
        <Group group={right} onToggle={onToggle} align="start" gridClass={side(right)} />
      </div>
    </TooltipProvider>
  );
}

/** Sección "Disponibles" del panel móvil: solo las inactivas, por grupo */
export function MobileAvailable({ headerArea, toolbarArea, onToggle }) {
  const groups = groupTools(headerArea, toolbarArea)
    .map((g) => ({
      ...g,
      tools: g.tools.filter((t) => t.area === "headerArea" && !MOBILE_HIDDEN.has(t.label)),
    }))
    .filter((g) => g.tools.length);
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.key} role="group" aria-label={g.title}>
          <span className="ft-group-label mb-2" style={{ color: "var(--ft-text)" }}>
            {g.title}
          </span>
          <div className="flex flex-wrap gap-2">
            {g.tools.map((t) => (
              <SlotButton key={t.id} tool={t} onToggle={onToggle} big />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
