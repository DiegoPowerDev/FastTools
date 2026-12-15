"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, rectSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import toast from "react-hot-toast";
import {
  IconArrowsMove,
  IconCopy,
  IconDeviceFloppy,
  IconDownload,
  IconEraser,
  IconNote,
  IconPencil,
  IconPlus,
  IconSearch,
  IconX,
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
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { useHorizontalWheel } from "@/hooks/useHorizontalWheel";
import styles from "../style.module.css";
import Linkified from "../Linkified";

// Los colores se guardan sin "#" (formato histórico de los datos del usuario)
const hex = (c, fallback) => {
  if (!c) return fallback;
  const v = String(c).trim().replace(/^#+/, "");
  return /^[0-9a-f]{3,8}$/i.test(v) ? `#${v}` : fallback;
};
const raw = (c) => String(c || "").trim().replace(/^#+/, "");

const PRESETS = [
  ["#b91c1c", "#fafafa"],
  ["#0f172a", "#38bdf8"],
  ["#052e16", "#4ade80"],
  ["#2e1065", "#e879f9"],
  ["#451a03", "#fbbf24"],
  ["#fafafa", "#111111"],
  ["#111111", "#fafafa"],
  ["#831843", "#fbcfe8"],
];

const isFilled = (n) => !!n?.title;

function NoteChip({ note, textTheme, editable, highlight, index }) {
  const filled = isFilled(note);
  // Sin color guardado: fondo oscuro translúcido y texto del tema (como se veía antes)
  const bg = hex(note.color1, "#000000b3");
  const fg = hex(note.color2, textTheme);
  const preview = (note.content || "").split("\n").find((l) => l.trim()) || "";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 16) * 0.02 }}
      style={{
        color: fg,
        backgroundColor: filled ? bg : "transparent",
        border: editable ? `1px dashed ${textTheme}80` : filled ? `1px solid ${fg}25` : "1px solid transparent",
        "--glow": filled ? bg : "transparent",
      }}
      className={[
        "group relative h-12 w-full rounded-[6px] px-2 flex items-center gap-2 select-none",
        "transition-[transform,box-shadow] duration-200",
        filled || editable ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_6px_18px_-6px_var(--glow)]" : "",
        highlight ? "ring-1 ring-offset-0" : "",
      ].join(" ")}
      title={filled ? note.title : editable ? "Espacio vacío" : undefined}
    >
      {filled ? (
        <>
          <IconNote className="h-6 w-6 shrink-0 opacity-90" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold">{note.title}</div>
            {preview && <div className="truncate text-[10px] opacity-60 font-mono">{preview}</div>}
          </div>
        </>
      ) : (
        editable && <span className="mx-auto font-mono text-[10px] uppercase tracking-widest opacity-40">vacío</span>
      )}
    </motion.div>
  );
}

function SortableChip({ note, index, onOpen, ...rest }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: String(note.id) });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined, opacity: isDragging ? 0.8 : 1 }}
      className="w-[260px] md:w-[290px] touch-none"
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <NoteChip note={note} index={index} editable {...rest} />
    </div>
  );
}

export default function NotesBoard({ notes = [], setNotes, moveNotes, theme, textTheme }) {
  const scrollRef = useRef(null);
  const searchRef = useRef(null);
  const [arrange, setArrange] = useState(false); // modo ordenar/editar huecos
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // Diálogo: { index, mode: "view" | "edit" }
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState({ title: "", content: "", color1: "", color2: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useHorizontalWheel(scrollRef);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } })
  );

  const current = open ? notes[open.index] : null;
  const dirty =
    open?.mode === "edit" &&
    current &&
    (draft.title !== (current.title || "") ||
      draft.content !== (current.content || "") ||
      raw(draft.color1) !== raw(current.color1) ||
      raw(draft.color2) !== raw(current.color2));

  const openNote = (index, mode) => {
    const n = notes[index];
    if (!n) return;
    setDraft({
      title: n.title || "",
      content: n.content || "",
      // Se conserva vacío si la nota no tenía color: guardar no la recolorea
      color1: hex(n.color1, ""),
      color2: hex(n.color2, ""),
    });
    setOpen({ index, mode });
  };

  const newNote = () => {
    const index = notes.findIndex((n) => !isFilled(n));
    if (index === -1) return toast.error(`Los ${notes.length} espacios de notas están ocupados`);
    openNote(index, "edit");
  };

  const close = (force = false) => {
    if (!force && dirty) return setConfirmDiscard(true);
    setOpen(null);
    setConfirmDiscard(false);
  };

  const save = () => {
    if (!open) return;
    if (!draft.title.trim()) return toast.error("Ponle un título a la nota");
    setNotes(open.index, draft.title.trim(), draft.content, raw(draft.color1), raw(draft.color2));
    toast.success("Nota guardada");
    setOpen(null);
  };

  const remove = () => {
    setNotes(open.index, "", "", "", "#FAFAFA");
    setConfirmDelete(false);
    setOpen(null);
    toast("Nota eliminada", { icon: "🗑️" });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(current?.content || "");
      toast.success("Copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const download = () => {
    const blob = new Blob([current?.content || ""], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(current?.title || "sin-titulo").replace(/[\\/:*?"<>|]/g, "_")}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // Atajos del editor: ⌘/Ctrl + S o ⌘/Ctrl + Enter guardan
  const onEditorKey = (e) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === "s" || e.key === "Enter")) {
      e.preventDefault();
      save();
    }
  };

  // Al abrir la búsqueda se enfoca; al cerrarla se limpia
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
    else setQuery("");
  }, [searchOpen]);

  const q = query.trim().toLowerCase();
  const filledCount = notes.filter(isFilled).length;
  const lastFilled = notes.map(isFilled).lastIndexOf(true);

  // Vista normal: respeta las posiciones (huecos incluidos) hasta la última nota
  // Búsqueda: solo coincidencias, compactas
  const visible = useMemo(() => {
    if (q)
      return notes
        .map((n, index) => ({ n, index }))
        .filter(({ n }) => isFilled(n) && `${n.title}\n${n.content}`.toLowerCase().includes(q));
    return notes.slice(0, lastFilled + 1).map((n, index) => ({ n, index }));
  }, [notes, q, lastFilled]);

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id || !moveNotes) return;
    const from = notes.findIndex((n) => String(n.id) === String(active.id));
    const to = notes.findIndex((n) => String(n.id) === String(over.id));
    if (from !== -1 && to !== -1) moveNotes(from, to);
  };

  const headerBtn = "flex h-10 w-10 items-center justify-center rounded-[4px] transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-90";

  return (
    <div style={{ border: `2px solid ${theme}` }} className="bg-black/30 flex flex-col h-full rounded-xl overflow-hidden">
      {/* Cabecera */}
      <div style={{ backgroundColor: theme, color: textTheme }} className="relative flex h-14 shrink-0 items-center px-2 gap-1">
        <button type="button" aria-label="Buscar notas" title="Buscar" onClick={() => setSearchOpen((v) => !v)} className={headerBtn}>
          {searchOpen ? <IconX size={22} /> : <IconSearch size={22} />}
        </button>
        <div className="flex-1 flex flex-col items-center leading-none">
          <div className="ft-title text-xl font-bold uppercase">Notas</div>
          <div className="mt-0.5 font-mono text-[10px] opacity-60">
            {filledCount}/{notes.length}
          </div>
        </div>
        <button type="button" aria-label="Nueva nota" title="Nueva nota" onClick={newNote} className={headerBtn}>
          <IconPlus size={24} />
        </button>
        <button
          type="button"
          aria-label={arrange ? "Terminar de ordenar" : "Ordenar notas"}
          aria-pressed={arrange}
          title={arrange ? "Listo" : "Ordenar y editar espacios"}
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
              onKeyDown={(e) => e.key === "Escape" && setSearchOpen(false)}
              placeholder="Buscar en títulos y contenido…"
              style={{ color: textTheme, border: `1px solid ${textTheme}60`, backgroundColor: theme }}
              className="h-8 text-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tablero */}
      <div
        ref={scrollRef}
        style={{ "--theme": textTheme, backgroundColor: `${theme}90` }}
        className={`w-full flex-1 min-h-0 overflow-x-auto overflow-y-hidden ${styles.scrollContainer}`}
      >
        {arrange && !q ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={notes.map((n) => String(n.id))} strategy={rectSortingStrategy}>
              <div className="grid grid-rows-4 h-full grid-flow-col auto-cols-max gap-2 md:gap-3 p-3 md:p-4">
                {notes.map((n, index) => (
                  <SortableChip key={n.id} note={n} index={index} textTheme={textTheme} onOpen={() => openNote(index, "edit")} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 font-mono text-xs" style={{ color: textTheme }}>
            {q ? (
              <>Ninguna nota coincide con “{query}”</>
            ) : (
              <>
                <span className="opacity-60">Aún no hay notas</span>
                <button type="button" onClick={newNote} style={{ backgroundColor: textTheme, color: theme }} className="rounded-[3px] px-3 py-1 font-bold">
                  + Nueva nota
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-rows-4 h-full grid-flow-col auto-cols-max gap-2 md:gap-3 p-3 md:p-4">
            {visible.map(({ n, index }, i) => (
              <div
                key={n.id}
                className="w-[260px] md:w-[290px]"
                onClick={() => isFilled(n) && openNote(index, "view")}
              >
                <NoteChip note={n} index={i} textTheme={textTheme} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ver / editar */}
      <Dialog open={!!open} onOpenChange={(v) => !v && close()}>
        <DialogContent
          style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
          className="w-[95vw] max-w-2xl max-h-[90dvh] overflow-y-auto gap-3"
          onKeyDown={open?.mode === "edit" ? onEditorKey : undefined}
        >
          <DialogTitle className="flex items-center justify-center gap-2 font-bold" style={{ color: textTheme }}>
            {open?.mode === "edit" ? (isFilled(current) ? "Editar nota" : "Nueva nota") : current?.title}
          </DialogTitle>
          <DialogDescription className="sr-only">Editor de notas</DialogDescription>

          {open?.mode === "view" && current && (
            <>
              <div
                style={{ "--theme": textTheme, borderColor: `${textTheme}40` }}
                className={`min-h-[40vh] max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words rounded-[4px] border bg-black/40 p-3 text-sm leading-relaxed ${styles.scrollContainer}`}
              >
                {current.content ? <Linkified text={current.content} color={textTheme} /> : <span className="opacity-40">Nota vacía</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 font-mono text-[11px] opacity-60">
                  {(current.content || "").trim().split(/\s+/).filter(Boolean).length} palabras · {(current.content || "").length} caracteres
                </span>
                <Button onClick={copy} variant="ghost" className="h-9 font-bold" style={{ color: textTheme }}>
                  <IconCopy size={18} /> Copiar
                </Button>
                <Button onClick={download} variant="ghost" className="h-9 font-bold" style={{ color: textTheme }}>
                  <IconDownload size={18} /> .txt
                </Button>
                <Button onClick={() => setOpen({ ...open, mode: "edit" })} className="h-9 font-bold" style={{ color: theme, backgroundColor: textTheme }}>
                  <IconPencil size={18} /> Editar
                </Button>
              </div>
            </>
          )}

          {open?.mode === "edit" && (
            <div className="flex flex-col gap-3">
              {/* Vista previa en vivo */}
              <div
                className="flex items-center gap-2 rounded-[6px] px-3 h-12 transition-colors duration-200"
                style={{ backgroundColor: draft.color1 || "#000000b3", color: draft.color2 || textTheme }}
              >
                <IconNote className="h-6 w-6 shrink-0" />
                <span className="truncate font-semibold">{draft.title || "Título de la nota"}</span>
              </div>

              <Input
                autoFocus
                aria-label="Título"
                value={draft.title}
                maxLength={80}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                placeholder="Título"
                style={{ color: textTheme, border: `1px solid ${textTheme}60` }}
                className="h-10 font-semibold"
              />
              <div className="relative">
                <Textarea
                  aria-label="Contenido"
                  rows={10}
                  value={draft.content}
                  onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))}
                  placeholder="Escribe lo que quieras… los enlaces se vuelven clicables."
                  style={{ "--theme": textTheme, color: textTheme, border: `1px solid ${textTheme}60` }}
                  className={`resize-y min-h-[160px] text-sm leading-relaxed ${styles.scrollContainer}`}
                />
                <span className="pointer-events-none absolute bottom-2 right-3 font-mono text-[10px] opacity-50">{draft.content.length}</span>
              </div>

              {/* Colores */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] uppercase tracking-widest opacity-60">Estilo</span>
                {PRESETS.map(([b, t]) => {
                  const active = draft.color1.toLowerCase() === b && draft.color2.toLowerCase() === t;
                  return (
                    <button
                      key={b + t}
                      type="button"
                      aria-label={`Estilo ${b} / ${t}`}
                      onClick={() => setDraft((d) => ({ ...d, color1: b, color2: t }))}
                      style={{ backgroundColor: b, color: t, outline: active ? `2px solid ${textTheme}` : `1px solid ${t}40`, outlineOffset: 2 }}
                      className="h-7 w-7 rounded-[4px] text-[11px] font-bold transition-transform hover:scale-110 active:scale-95"
                    >
                      A
                    </button>
                  );
                })}
                <label className="ml-auto flex items-center gap-1 font-mono text-[11px]" title="Fondo">
                  FONDO
                  <input type="color" value={(draft.color1 || "#000000").slice(0, 7)} onChange={(e) => setDraft((d) => ({ ...d, color1: e.target.value }))} className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent" />
                </label>
                <label className="flex items-center gap-1 font-mono text-[11px]" title="Texto">
                  TEXTO
                  <input type="color" value={(draft.color2 || textTheme || "#ffffff").slice(0, 7)} onChange={(e) => setDraft((d) => ({ ...d, color2: e.target.value }))} className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent" />
                </label>
              </div>

              <div className="flex items-center gap-2">
                {isFilled(current) && (
                  <Button variant="destructive" className="h-10 font-bold" onClick={() => setConfirmDelete(true)}>
                    <IconEraser size={18} /> Eliminar
                  </Button>
                )}
                <span className="hidden md:inline flex-1 text-right font-mono text-[10px] opacity-50">⌘/Ctrl + S para guardar</span>
                <Button onClick={save} className="h-10 flex-1 md:flex-none md:w-40 font-bold" style={{ color: theme, backgroundColor: textTheme }}>
                  <IconDeviceFloppy size={18} /> Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{current?.title}”?</AlertDialogTitle>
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

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar cambios?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Los cambios de esta nota no se han guardado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={{ color: theme, backgroundColor: textTheme }} className="font-bold">
              Seguir editando
            </AlertDialogCancel>
            <Button variant="destructive" className="font-bold" onClick={() => close(true)}>
              Descartar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
