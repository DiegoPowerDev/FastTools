"use client";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, rectSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import toast from "react-hot-toast";
import {
  IconArrowsMove,
  IconCopy,
  IconDeviceFloppy,
  IconEraser,
  IconEye,
  IconEyeClosed,
  IconPencil,
  IconPlus,
  IconSearch,
  IconSparkles,
  IconX,
  IconExternalLink,
} from "@tabler/icons-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useHorizontalWheel } from "@/hooks/useHorizontalWheel";
import styles from "../style.module.css";
import { isDown, useLinkHealth } from "@/hooks/useLinkHealth";

const isFilled = (l) => !!(l?.link || l?.nombre);

const normalizeUrl = (u) => {
  const v = (u || "").trim();
  if (!v) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return v; // https:, mailto:, etc.
  return `https://${v}`;
};

const hostOf = (u) => {
  try {
    return new URL(normalizeUrl(u)).host.replace(/^www\./, "");
  } catch {
    return "";
  }
};

// Nombre sugerido a partir del dominio: "github.com" → "Github"
const suggestName = (u) => {
  const h = hostOf(u).split(".");
  const base = h.length > 1 ? h[h.length - 2] : h[0];
  return base ? base[0].toUpperCase() + base.slice(1) : "";
};

// Favicon (opcional): solo se usa si el usuario pulsa "Auto"
const faviconFor = (u) => {
  const h = hostOf(u);
  return h ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64` : "";
};

function LinkIcon({ link, size = 32 }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [link.icono]);
  const letter = (link.nombre || hostOf(link.link) || "?")[0]?.toUpperCase();
  if (link.icono && !broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={link.icono} alt="" width={size} height={size} onError={() => setBroken(true)} className="pointer-events-none rounded-[6px] object-contain" style={{ width: size, height: size }} />
    );
  return (
    <span
      className="flex items-center justify-center rounded-[6px] font-bold text-sm bg-white/10"
      style={{ width: size, height: size }}
    >
      {letter}
    </span>
  );
}

function LinkChip(props) {
  const { link, showNames } = props;
  // En la vista de solo iconos, el nombre aparece en un tooltip al pasar el ratón
  if (showNames || !isFilled(link)) return <LinkChipBody {...props} />;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <LinkChipBody {...props} />
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[240px] text-center">
        <div className="font-semibold normal-case tracking-normal">{link.nombre || hostOf(link.link)}</div>
        <div className="text-[10px] opacity-60">{hostOf(link.link)}</div>
        {props.down && <div className="mt-1 text-[10px] font-bold text-amber-300">⚠ No funciona: {props.down.reason}</div>}
      </TooltipContent>
    </Tooltip>
  );
}

const LinkChipBody = forwardRef(function LinkChipBody({ link, textTheme, showNames, arrange, index, onCopy, down, ...rest }, ref) {
  const filled = isFilled(link);
  return (
    <motion.div
      ref={ref}
      {...rest}
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2, delay: Math.min(index, 20) * 0.015 }}
      style={{
        color: textTheme,
        outline: arrange ? `1px dashed ${textTheme}80` : undefined,
        "--glow": textTheme,
      }}
      className={[
        "group relative h-12 flex items-center gap-2 rounded-[8px] select-none",
        showNames ? "w-[250px] md:w-[270px] px-2" : "w-12 justify-center",
        filled ? "bg-black/80" : "",
        filled || arrange ? "cursor-pointer transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_var(--glow),0_8px_20px_-10px_var(--glow)]" : "",
      ].join(" ")}
      title={showNames && filled ? `${link.nombre || ""}${link.link ? `\n${link.link}` : ""}${down ? `\n⚠ ${down.reason}` : ""}` : undefined}
    >
      {filled && down && (
        <span
          aria-label={`Enlace caído: ${down.reason}`}
          className="absolute -right-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-[3px] bg-amber-400 text-[11px] font-black leading-none text-black shadow"
        >
          !
        </span>
      )}
      {filled ? (
        <>
          <LinkIcon link={link} size={showNames ? 30 : 32} />
          {showNames && (
            <>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-sm font-semibold">{link.nombre || hostOf(link.link)}</div>
                <div className="truncate font-mono text-[10px] opacity-50">{hostOf(link.link)}</div>
              </div>
              {!arrange && (
                <button
                  type="button"
                  aria-label={`Copiar enlace de ${link.nombre}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopy(link.link);
                  }}
                  className="rounded-[3px] p-1 opacity-0 transition-opacity group-hover:opacity-70 hover:!opacity-100"
                >
                  <IconCopy size={16} />
                </button>
              )}
            </>
          )}
        </>
      ) : (
        arrange && <IconPlus size={16} className="mx-auto opacity-30" />
      )}
    </motion.div>
  );
});

function SortableLink({ link, onOpen, ...rest }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: String(link.id) });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      className="touch-none"
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <LinkChip link={link} arrange {...rest} />
    </div>
  );
}

export default function LinksBoard({ links = [], setLinks, moveLink, theme, textTheme, displayLinks, setDisplayLinks }) {
  const scrollRef = useRef(null);
  const searchRef = useRef(null);
  const [arrange, setArrange] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null); // índice
  const [draft, setDraft] = useState({ nombre: "", link: "", icono: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const showNames = !!displayLinks;

  useHorizontalWheel(scrollRef);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
    else setQuery("");
  }, [searchOpen]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } })
  );

  const current = editing !== null ? links[editing] : null;
  const filledCount = links.filter(isFilled).length;
  const lastFilled = links.map(isFilled).lastIndexOf(true);
  const q = query.trim().toLowerCase();

  // Avisos de enlaces caídos (solo lectura: no cambia nada guardado)
  const urls = useMemo(() => links.filter((l) => isFilled(l) && l.link).map((l) => normalizeUrl(l.link)), [links]);
  const { health, checking, recheck } = useLinkHealth(urls);
  const downOf = (l) => {
    const h = l?.link ? health[normalizeUrl(l.link)] : null;
    return isDown(h) ? h : null;
  };
  const downCount = links.filter((l) => isFilled(l) && downOf(l)).length;

  const visible = useMemo(() => {
    if (q)
      return links
        .map((l, index) => ({ l, index }))
        .filter(({ l }) => isFilled(l) && `${l.nombre} ${l.link}`.toLowerCase().includes(q));
    return links.slice(0, lastFilled + 1).map((l, index) => ({ l, index }));
  }, [links, q, lastFilled]);

  const edit = (index) => {
    const l = links[index];
    setDraft({ nombre: l?.nombre || "", link: l?.link || "", icono: l?.icono || "" });
    setEditing(index);
  };

  const newLink = () => {
    const index = links.findIndex((l) => !isFilled(l));
    if (index === -1) return toast.error(`Los ${links.length} espacios de enlaces están ocupados`);
    edit(index);
  };

  const openLink = (l) => {
    if (!l.link) return;
    window.open(normalizeUrl(l.link), "_blank", "noopener,noreferrer");
  };

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(normalizeUrl(url));
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const save = () => {
    const url = normalizeUrl(draft.link);
    if (!url) return toast.error("Agrega una URL");
    try {
      new URL(url);
    } catch {
      return toast.error("Esa URL no parece válida");
    }
    setLinks(editing, draft.nombre.trim() || suggestName(url), url, draft.icono.trim());
    toast.success("Enlace guardado");
    setEditing(null);
  };

  const remove = () => {
    setLinks(editing, "", "", "");
    setConfirmDelete(false);
    setEditing(null);
    toast("Enlace eliminado", { icon: "🗑️" });
  };

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id || !moveLink) return;
    const from = links.findIndex((l) => String(l.id) === String(active.id));
    const to = links.findIndex((l) => String(l.id) === String(over.id));
    if (from !== -1 && to !== -1) moveLink(from, to);
  };

  const headerBtn = "flex h-10 w-10 items-center justify-center rounded-[4px] transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-90";
  const gridClass = "grid h-full grid-flow-col auto-cols-max grid-rows-[repeat(auto-fill,3rem)] content-start gap-2 p-3 md:p-4";
  const field = { color: textTheme, border: `1px solid ${textTheme}60` };

  return (
    <TooltipProvider delayDuration={120} skipDelayDuration={300}>
    <div style={{ border: `2px solid ${theme}` }} className="flex flex-col h-full w-full rounded-xl overflow-hidden">
      <div style={{ backgroundColor: theme, color: textTheme }} className="relative h-14 shrink-0 flex items-center px-2 gap-1">
        <button type="button" aria-label="Buscar enlaces" title="Buscar" onClick={() => setSearchOpen((v) => !v)} className={headerBtn}>
          {searchOpen ? <IconX size={22} /> : <IconSearch size={22} />}
        </button>
        {setDisplayLinks && (
          <button
            type="button"
            aria-label={showNames ? "Mostrar solo iconos" : "Mostrar nombres"}
            title={showNames ? "Solo iconos" : "Mostrar nombres"}
            onClick={() => setDisplayLinks()}
            className={headerBtn}
          >
            {showNames ? <IconEye size={22} /> : <IconEyeClosed size={22} />}
          </button>
        )}
        <div className="flex-1 flex flex-col items-center leading-none">
          <div className="ft-title text-xl font-bold uppercase">Enlaces</div>
          <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px]">
            <span className="opacity-60">
              {filledCount}/{links.length}
            </span>
            {downCount > 0 && (
              <button
                type="button"
                onClick={recheck}
                disabled={checking}
                title="Volver a comprobar"
                className="rounded-[2px] bg-amber-400 px-1 font-bold text-black disabled:opacity-60"
              >
                {checking ? "comprobando…" : `⚠ ${downCount} ${downCount === 1 ? "caído" : "caídos"}`}
              </button>
            )}
          </div>
        </div>
        <button type="button" aria-label="Nuevo enlace" title="Nuevo enlace" onClick={newLink} className={headerBtn}>
          <IconPlus size={24} />
        </button>
        <button
          type="button"
          aria-label={arrange ? "Terminar de ordenar" : "Ordenar enlaces"}
          aria-pressed={arrange}
          title={arrange ? "Listo" : "Ordenar y editar"}
          onClick={() => setArrange((v) => !v)}
          className={headerBtn}
          style={arrange ? { backgroundColor: textTheme, color: theme } : undefined}
        >
          {arrange ? <IconArrowsMove size={22} /> : <IconPencil size={22} />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="px-3 pt-2"
            style={{ backgroundColor: `${theme}90` }}
          >
            <Input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearchOpen(false);
                // Enter abre el primer resultado
                if (e.key === "Enter" && q && visible[0]) openLink(visible[0].l);
              }}
              placeholder="Busca por nombre o URL · Enter abre el primero"
              style={{ ...field, backgroundColor: theme }}
              className="h-8 text-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <div
        ref={scrollRef}
        style={{ "--theme": textTheme, backgroundColor: `${theme}90` }}
        className={`w-full flex-1 min-h-0 overflow-x-auto overflow-y-hidden ${styles.scrollContainer}`}
      >
        {arrange && !q ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={links.map((l) => String(l.id))} strategy={rectSortingStrategy}>
              <div className={gridClass}>
                {links.map((l, index) => (
                  <SortableLink key={l.id} link={l} index={index} textTheme={textTheme} showNames={showNames} onCopy={copy} onOpen={() => edit(index)} down={downOf(l)} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 font-mono text-xs" style={{ color: textTheme }}>
            {q ? (
              <>Ningún enlace coincide con “{query}”</>
            ) : (
              <>
                <span className="opacity-60">Aún no hay enlaces</span>
                <button type="button" onClick={newLink} style={{ backgroundColor: textTheme, color: theme }} className="rounded-[3px] px-3 py-1 font-bold">
                  + Nuevo enlace
                </button>
              </>
            )}
          </div>
        ) : (
          <div className={gridClass}>
            {visible.map(({ l, index }, i) => (
              <div key={l.id} onClick={() => isFilled(l) && openLink(l)} onAuxClick={(e) => e.button === 1 && openLink(l)}>
                <LinkChip link={l} index={i} textTheme={textTheme} showNames={showNames} onCopy={copy} down={downOf(l)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={editing !== null} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent
          style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
          className="w-[95vw] max-w-lg gap-3"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              save();
            }
          }}
        >
          <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
            {isFilled(current) ? "Editar enlace" : "Nuevo enlace"}
          </DialogTitle>
          <DialogDescription className="sr-only">Editor de enlaces</DialogDescription>
          {downOf(current) && draft.link === current?.link && (
            <div className="rounded-[4px] border border-amber-400/60 bg-amber-950/50 p-2 font-mono text-xs text-amber-200">
              ⚠ Este enlace no funciona: {downOf(current).reason}. Revisa la URL o elimínalo.
            </div>
          )}

          {/* Vista previa */}
          <div className="flex items-center gap-3 rounded-[8px] bg-black/60 p-2">
            <LinkIcon link={{ ...draft, link: draft.link }} size={40} />
            <div className="min-w-0 leading-tight">
              <div className="truncate font-semibold">{draft.nombre || suggestName(draft.link) || "Nombre"}</div>
              <div className="truncate font-mono text-[11px] opacity-60">{draft.link ? normalizeUrl(draft.link) : "https://…"}</div>
            </div>
          </div>

          <label className="flex flex-col gap-1 text-sm font-bold">
            URL
            <Input
              autoFocus
              aria-label="URL"
              value={draft.link}
              onChange={(e) => setDraft((d) => ({ ...d, link: e.target.value }))}
              onPaste={(e) => {
                // Al pegar una URL sin nombre, se sugiere uno a partir del dominio
                const pasted = e.clipboardData.getData("text");
                if (!draft.nombre && pasted) setTimeout(() => setDraft((d) => ({ ...d, nombre: d.nombre || suggestName(pasted) })), 0);
              }}
              placeholder="github.com/you"
              style={field}
              className="font-mono text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Nombre
            <Input aria-label="Nombre" value={draft.nombre} maxLength={60} onChange={(e) => setDraft((d) => ({ ...d, nombre: e.target.value }))} placeholder={suggestName(draft.link) || "Mi enlace"} style={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">
            <span className="flex items-center justify-between">
              URL del icono <span className="font-mono text-[10px] font-normal opacity-50">opcional</span>
            </span>
            <div className="flex gap-2">
              <Input aria-label="URL del icono" value={draft.icono} onChange={(e) => setDraft((d) => ({ ...d, icono: e.target.value }))} placeholder="https://…/icon.png" style={field} className="font-mono text-xs" />
              <Button
                type="button"
                variant="ghost"
                disabled={!hostOf(draft.link)}
                onClick={() => setDraft((d) => ({ ...d, icono: faviconFor(d.link) }))}
                title="Usar el favicon del sitio (desde el servicio de favicons de Google)"
                style={{ color: textTheme, border: `1px solid ${textTheme}60` }}
                className="shrink-0 font-bold"
              >
                <IconSparkles size={16} /> Auto
              </Button>
            </div>
          </label>

          <div className="flex items-center gap-2 pt-1">
            {isFilled(current) && (
              <>
                <Button variant="destructive" className="h-10 font-bold" onClick={() => setConfirmDelete(true)}>
                  <IconEraser size={18} />
                </Button>
                <Button type="button" variant="ghost" className="h-10" style={{ color: textTheme }} onClick={() => openLink(current)} title="Abrir">
                  <IconExternalLink size={18} />
                </Button>
              </>
            )}
            <Button onClick={save} className="h-10 flex-1 font-bold" style={{ color: theme, backgroundColor: textTheme }}>
              <IconDeviceFloppy size={18} /> Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{current?.nombre || hostOf(current?.link)}”?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={{ color: theme, backgroundColor: textTheme }} className="font-bold">
              Cancelar
            </AlertDialogCancel>
            <Button variant="destructive" className="font-bold" onClick={remove}>
              Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </TooltipProvider>
  );
}
