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
  IconArrowLeft,
  IconChevronRight,
  IconFilePlus,
  IconFileText,
  IconFolderFilled,
  IconFolderOpen,
  IconFolderPlus,
  IconHome,
  IconStar,
  IconStarFilled,
  IconTrash,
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
import styles from "../style.module.css";
import Markdown, { stripMarkdown } from "../Markdown";
import { hex, raw, isFilled, MD_TOOLS } from "./notesShared";
import NotesWriter from "./NotesWriter";
import { useTextHistory } from "@/hooks/useTextHistory";
import { useIsMobile } from "@/hooks/useIsMobile";
import { IconArrowBackUp, IconArrowForwardUp, IconArrowsMaximize, IconArrowsMinimize } from "@tabler/icons-react";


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


function NoteChip({ note, textTheme, editable, highlight, index, showFolder = true }) {
  const filled = isFilled(note);
  // Sin color guardado: fondo oscuro translúcido y texto del tema (como se veía antes)
  const bg = hex(note.color1, "#000000b3");
  const fg = hex(note.color2, textTheme);
  const preview = stripMarkdown((note.content || "").split("\n").find((l) => l.trim() && !/^\s*```/.test(l)) || "");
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
            <div className="flex items-center gap-1">
              <span className="truncate text-sm font-semibold">{note.title}</span>
              {showFolder && note.folder && (
                <span className="ml-auto shrink-0 max-w-[40%] truncate rounded-[2px] bg-black/30 px-1 font-mono text-[9px] uppercase opacity-70">
                  {note.folder}
                </span>
              )}
            </div>
            {preview && <div className="truncate text-[10px] opacity-60 font-mono">{preview}</div>}
          </div>
        </>
      ) : (
        editable && <span className="mx-auto font-mono text-[10px] uppercase tracking-widest opacity-40">vacío</span>
      )}
    </motion.div>
  );
}

const notePreview = (n) =>
  stripMarkdown((n.content || "").split("\n").find((l) => l.trim() && !/^\s*```/.test(l)) || "");

// Elemento del explorador: carpeta o archivo (nota)
function ExplorerTile({ kind, name, meta, note, favorite, textTheme, index, onOpen, onToggleFavorite }) {
  const isFolder = kind === "folder";
  const bg = note ? hex(note.color1, "#1a1a1a") : null;
  const fg = note ? hex(note.color2, textTheme) : null;
  return (
    <div
      className="ft-rise group relative"
      style={{ animationDelay: `${Math.min(index, 18) * 25}ms` }}
    >
      <button
        type="button"
        onClick={onOpen}
        title={isFolder ? `Abrir carpeta ${name}` : name}
        style={{ color: textTheme, "--glow": `${textTheme}30` }}
        className="flex min-h-[112px] w-full flex-col items-center gap-1.5 rounded-[6px] p-2 text-center transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-white/[0.06] focus-visible:bg-white/[0.08] active:scale-95"
      >
        {isFolder ? (
          <span className="relative flex h-14 w-16 items-center justify-center">
            <IconFolderFilled size={60} className="transition-transform duration-200 group-hover:scale-105" style={{ color: textTheme }} />
          </span>
        ) : (
          <span
            className="relative flex h-14 w-11 items-center justify-center transition-transform duration-200 group-hover:scale-105"
            style={{
              backgroundColor: bg,
              color: fg,
              clipPath: "polygon(0 0, 70% 0, 100% 22%, 100% 100%, 0 100%)",
              boxShadow: `inset 0 0 0 1px ${fg}30`,
            }}
            aria-hidden
          >
            <span className="absolute right-0 top-0 h-[22%] w-[30%]" style={{ backgroundColor: `${fg}40` }} />
            <IconFileText size={22} />
          </span>
        )}
        <span className="line-clamp-2 w-full break-words text-xs font-semibold leading-tight">{name}</span>
        {meta && <span className="w-full truncate font-mono text-[10px] opacity-50">{meta}</span>}
      </button>
      {isFolder && onToggleFavorite && (
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={favorite}
          aria-label={favorite ? `Quitar ${name} de favoritas` : `Marcar ${name} como favorita`}
          title={favorite ? "Quitar de favoritas" : "Marcar como favorita"}
          style={{ color: textTheme }}
          className={`absolute right-1 top-1 rounded-[3px] p-1 transition-opacity hover:bg-white/10 ${favorite ? "opacity-100" : "opacity-0 focus-visible:opacity-100 group-hover:opacity-70"}`}
        >
          {favorite ? <IconStarFilled size={14} className="text-ft-accent2" /> : <IconStar size={14} />}
        </button>
      )}
    </div>
  );
}

function SortableChip({ note, index, onOpen, ...rest }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: String(note.id) });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined, opacity: isDragging ? 0.8 : 1 }}
      className="touch-none"
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <NoteChip note={note} index={index} editable {...rest} />
    </div>
  );
}


export default function NotesBoard({
  notes = [],
  setNotes,
  moveNotes,
  noteFolders = [],
  setNoteFolders,
  favoriteFolders = [],
  setFavoriteFolders,
  theme,
  textTheme,
  expanded: expandedProp = false,
  onToggleExpand,
}) {
  // Modo escritura (vista ampliada): solo escritorio
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  const editorRef = useRef(null);
  const [session, setSession] = useState(0); // historial nuevo por cada nota abierta
  const [folder, setFolder] = useState(null); // carpeta seleccionada (null = todas)
  const [newFolder, setNewFolder] = useState(null); // texto de carpeta nueva (null = cerrado)
  const [preview, setPreview] = useState(false);
  const searchRef = useRef(null);
  const [arrange, setArrange] = useState(false); // modo ordenar/editar huecos
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // Diálogo: { index, mode: "view" | "edit" }
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState({ title: "", content: "", color1: "", color2: "", folder: "" });
  const hist = useTextHistory(draft.content, (content) => setDraft((d) => ({ ...d, content })), editorRef, session);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmFolder, setConfirmFolder] = useState(null);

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
      raw(draft.color2) !== raw(current.color2) ||
      draft.folder !== (current.folder || ""));

  // Carpetas: las guardadas + las que ya usan las notas (nunca se pierde ninguna)
  const folders = useMemo(() => {
    const set = new Set((noteFolders || []).filter(Boolean));
    notes.forEach((n) => isFilled(n) && n.folder && set.add(n.folder));
    return [...set];
  }, [noteFolders, notes]);
  const folderCount = (f) => notes.filter((n) => isFilled(n) && n.folder === f).length;
  const favorites = useMemo(() => (favoriteFolders || []).filter((f) => folders.includes(f)), [favoriteFolders, folders]);
  const toggleFavorite = (f) => {
    if (!setFavoriteFolders) return;
    const list = favoriteFolders || [];
    setFavoriteFolders(list.includes(f) ? list.filter((x) => x !== f) : [...list, f]);
  };
  const openFolder = (f) => {
    setFolder(f);
    setSearchOpen(false);
  };

  const addFolder = (name) => {
    const clean = name.trim().slice(0, 40);
    if (!clean) return null;
    if (!folders.includes(clean)) setNoteFolders?.([...(noteFolders || []), clean]);
    return clean;
  };
  const removeFolder = (f) => {
    // Las notas no se borran: solo salen de la carpeta
    notes.forEach((n, i) => {
      if (n.folder === f) setNotes(i, n.title, n.content, n.color1, n.color2, { folder: "" });
    });
    setNoteFolders?.((noteFolders || []).filter((x) => x !== f));
    if ((favoriteFolders || []).includes(f)) setFavoriteFolders?.(favoriteFolders.filter((x) => x !== f));
    if (folder === f) setFolder(null);
    toast(`Carpeta “${f}” eliminada (sus notas se conservan)`);
  };

  const openNote = (index, mode) => {
    const n = notes[index];
    if (!n) return;
    setDraft({
      title: n.title || "",
      content: n.content || "",
      // Se conserva vacío si la nota no tenía color: guardar no la recolorea
      color1: hex(n.color1, ""),
      color2: hex(n.color2, ""),
      folder: n.folder || (isFilled(n) ? "" : folder || ""),
    });
    setPreview(false);
    setSession((k) => k + 1);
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
    if (draft.folder) addFolder(draft.folder);
    setNotes(open.index, draft.title.trim(), draft.content, raw(draft.color1), raw(draft.color2), { folder: draft.folder });
    toast.success("Nota guardada");
    setOpen(null);
  };

  const remove = () => {
    setNotes(open.index, "", "", "", "#FAFAFA", { folder: "" });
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
    const blob = new Blob([current?.content || ""], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(current?.title || "sin-titulo").replace(/[\\/:*?"<>|]/g, "_")}.md`;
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

  // Vista normal: respeta las posiciones (huecos incluidos) hasta la última nota
  // Búsqueda: solo coincidencias, compactas
  // Búsqueda: en todas las carpetas. Si no, la carpeta abierta (o las notas sueltas en la raíz)
  const visible = useMemo(
    () =>
      notes
        .map((n, index) => ({ n, index }))
        .filter(({ n }) => {
          if (!isFilled(n)) return false;
          if (q) return `${n.title}\n${n.content}`.toLowerCase().includes(q);
          return folder === null ? !n.folder || !folders.includes(n.folder) : n.folder === folder;
        }),
    [notes, q, folder, folders]
  );

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id || !moveNotes) return;
    const from = notes.findIndex((n) => String(n.id) === String(active.id));
    const to = notes.findIndex((n) => String(n.id) === String(over.id));
    if (from !== -1 && to !== -1) moveNotes(from, to);
  };

  const smallBtn = "flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-90";
  const headerBtn = "flex h-10 w-10 items-center justify-center rounded-[4px] transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-90";

  return (
    <div style={{ border: `2px solid ${theme}` }} className="bg-black/30 flex flex-col h-full rounded-xl overflow-hidden">
      {/* Cabecera */}
      <div style={{ backgroundColor: theme, color: textTheme }} className="relative flex h-14 shrink-0 items-center px-2 gap-1">
        {expanded ? (
          <span className="w-10" aria-hidden />
        ) : (
          <button type="button" aria-label="Buscar notas" title="Buscar" onClick={() => setSearchOpen((v) => !v)} className={headerBtn}>
            {searchOpen ? <IconX size={22} /> : <IconSearch size={22} />}
          </button>
        )}
        <div className="flex-1 flex flex-col items-center leading-none">
          <div className="ft-title text-xl font-bold uppercase">Notas</div>
          <div className="mt-0.5 font-mono text-[10px] opacity-60">
            {filledCount}/{notes.length}
          </div>
        </div>
        {!expanded && (
        <>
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
        </>
        )}
        {onToggleExpand && (
          <button
            type="button"
            onClick={() => {
              if (expanded && document.querySelector("[data-ft-unsaved]")) return toast.error("Guarda o descarta los cambios de la nota antes de salir");
              onToggleExpand();
            }}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Modo escritura: carpetas, editor y vista previa a la vez"}
            className={`${headerBtn} hidden md:flex`}
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>

      {expanded ? (
        <NotesWriter
          notes={notes}
          setNotes={setNotes}
          folders={folders}
          favorites={favorites}
          addFolder={addFolder}
          theme={theme}
          textTheme={textTheme}
        />
      ) : (
      <>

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

      {/* Favoritas: accesos directos a carpetas */}
      <div
        style={{ backgroundColor: `${theme}90`, "--theme": textTheme, color: textTheme, borderColor: `${textTheme}20` }}
        className={`flex shrink-0 items-center gap-1.5 overflow-x-auto border-b px-3 py-2 ${styles.scrollContainer}`}
        aria-label="Carpetas favoritas"
      >
        <IconStarFilled size={14} className="shrink-0 text-ft-accent2" aria-hidden />
        {favorites.length ? (
          favorites.map((f) => {
            const active = folder === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => openFolder(active ? null : f)}
                aria-pressed={active}
                title={`Abrir ${f}`}
                style={active ? { backgroundColor: textTheme, color: theme } : { outline: `1px solid ${textTheme}35` }}
                className="flex shrink-0 items-center gap-1.5 rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-95"
              >
                <IconFolderFilled size={14} />
                <span className="max-w-[120px] truncate">{f}</span>
                <span className="opacity-60">{folderCount(f)}</span>
              </button>
            );
          })
        ) : (
          <span className="truncate font-mono text-[11px] opacity-50">Marca carpetas con ★ para fijarlas aquí</span>
        )}
      </div>

      {/* Ruta actual */}
      <div
        style={{ backgroundColor: `${theme}90`, color: textTheme }}
        className="flex h-10 shrink-0 items-center gap-1 px-2 font-mono text-xs"
      >
        {folder !== null && (
          <button type="button" onClick={() => openFolder(null)} aria-label="Volver a todas las notas" title="Atrás" className={smallBtn}>
            <IconArrowLeft size={16} />
          </button>
        )}
        <button
          type="button"
          onClick={() => openFolder(null)}
          className={`flex items-center gap-1 rounded-[3px] px-1.5 py-1 hover:bg-white/10 ${folder === null ? "font-bold" : "opacity-70"}`}
        >
          <IconHome size={14} /> Notas
        </button>
        {folder !== null && (
          <>
            <IconChevronRight size={14} className="shrink-0 opacity-40" aria-hidden />
            <span className="flex min-w-0 items-center gap-1 font-bold">
              <IconFolderOpen size={14} className="shrink-0" />
              <span className="truncate">{folder}</span>
            </span>
            <button
              type="button"
              onClick={() => toggleFavorite(folder)}
              aria-pressed={favorites.includes(folder)}
              aria-label={favorites.includes(folder) ? `Quitar ${folder} de favoritas` : `Marcar ${folder} como favorita`}
              title={favorites.includes(folder) ? "Quitar de favoritas" : "Marcar como favorita"}
              className={smallBtn}
            >
              {favorites.includes(folder) ? <IconStarFilled size={16} className="text-ft-accent2" /> : <IconStar size={16} />}
            </button>
          </>
        )}
        <span className="flex-1" />
        {q ? (
          <span className="opacity-60">{visible.length} resultados</span>
        ) : newFolder === null ? (
          <>
            {folder !== null && (
              <button
                type="button"
                onClick={() => setConfirmFolder(folder)}
                aria-label={`Eliminar carpeta ${folder}`}
                title="Eliminar carpeta (las notas se conservan)"
                className={smallBtn}
              >
                <IconTrash size={16} />
              </button>
            )}
            {folder === null && setNoteFolders && (
              <button type="button" onClick={() => setNewFolder("")} aria-label="Nueva carpeta" title="Nueva carpeta" className={smallBtn}>
                <IconFolderPlus size={18} />
              </button>
            )}
            <button type="button" onClick={newNote} aria-label="Nueva nota aquí" title="Nueva nota aquí" className={smallBtn}>
              <IconFilePlus size={18} />
            </button>
          </>
        ) : (
          <input
            autoFocus
            value={newFolder}
            maxLength={40}
            onChange={(e) => setNewFolder(e.target.value)}
            onBlur={() => setNewFolder(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const f = addFolder(newFolder);
                if (f) openFolder(f);
                setNewFolder(null);
              } else if (e.key === "Escape") setNewFolder(null);
            }}
            placeholder="Nombre de carpeta"
            aria-label="Nombre de la carpeta nueva"
            style={{ color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme }}
            className="h-7 w-44 shrink-0 rounded-[3px] px-2 text-[11px]"
          />
        )}
      </div>

      {/* Explorador */}
      <div
        style={{ "--theme": textTheme, backgroundColor: `${theme}90` }}
        className={`w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${styles.scrollContainer}`}
      >
        {arrange && !q ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={notes.map((n) => String(n.id))} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-1 content-start gap-2 p-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
                {notes.map((n, index) => (
                  <SortableChip key={n.id} note={n} index={index} textTheme={textTheme} onOpen={() => openNote(index, "edit")} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : (
          <div
            key={`${folder ?? "__root"}-${q ? "q" : ""}`}
            className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] content-start gap-1.5 p-3"
          >
            {!q &&
              folder === null &&
              folders.map((f, i) => (
                <ExplorerTile
                  key={`f-${f}`}
                  kind="folder"
                  index={i}
                  name={f}
                  meta={`${folderCount(f)} ${folderCount(f) === 1 ? "nota" : "notas"}`}
                  favorite={favorites.includes(f)}
                  textTheme={textTheme}
                  onOpen={() => openFolder(f)}
                  onToggleFavorite={() => toggleFavorite(f)}
                />
              ))}
            {visible.map(({ n, index }, i) => (
              <ExplorerTile
                key={n.id}
                kind="file"
                index={i + (folder === null && !q ? folders.length : 0)}
                name={n.title}
                meta={q && n.folder ? n.folder : notePreview(n)}
                note={n}
                textTheme={textTheme}
                onOpen={() => openNote(index, "view")}
              />
            ))}
            {!q && (
              <button
                type="button"
                onClick={newNote}
                style={{ color: textTheme, border: `1px dashed ${textTheme}40` }}
                className="ft-rise flex min-h-[112px] flex-col items-center justify-center gap-1 rounded-[6px] p-2 font-mono text-[11px] opacity-60 transition-opacity hover:opacity-100"
              >
                <IconPlus size={22} />
                Nueva nota
              </button>
            )}
            {q && visible.length === 0 && (
              <p className="col-span-full py-6 text-center font-mono text-xs opacity-60" style={{ color: textTheme }}>
                Ninguna nota coincide con “{query}”
              </p>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {/* Eliminar carpeta */}
      <AlertDialog open={!!confirmFolder} onOpenChange={(v) => !v && setConfirmFolder(null)}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la carpeta “{confirmFolder}”?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>
              Sus {confirmFolder ? folderCount(confirmFolder) : 0} notas no se borran: pasan a la raíz de Notas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={{ color: theme, backgroundColor: textTheme }} className="font-bold">
              Cancelar
            </AlertDialogCancel>
            <Button
              variant="destructive"
              className="font-bold"
              onClick={() => {
                removeFolder(confirmFolder);
                setConfirmFolder(null);
              }}
            >
              Eliminar carpeta
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
                className={`min-h-[40vh] max-h-[60vh] overflow-y-auto break-words rounded-[4px] border bg-black/40 p-3 text-sm leading-relaxed ${styles.scrollContainer}`}
              >
                {current.content ? <Markdown text={current.content} color={textTheme} /> : <span className="opacity-40">Nota vacía</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 font-mono text-[11px] opacity-60">
                  {(current.content || "").trim().split(/\s+/).filter(Boolean).length} palabras · {(current.content || "").length} caracteres
                </span>
                <Button onClick={copy} variant="ghost" className="h-9 font-bold" style={{ color: textTheme }}>
                  <IconCopy size={18} /> Copiar
                </Button>
                <Button onClick={download} variant="ghost" className="h-9 font-bold" style={{ color: textTheme }}>
                  <IconDownload size={18} /> .md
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
              {/* Carpeta */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 font-mono text-[11px] uppercase tracking-widest opacity-60">Carpeta</span>
                {["", ...folders].map((f) => {
                  const active = draft.folder === f;
                  return (
                    <button
                      key={f || "__none"}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, folder: f }))}
                      style={active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` }}
                      className="rounded-[3px] px-2 py-0.5 font-mono text-[11px]"
                    >
                      {f || "Ninguna"}
                    </button>
                  );
                })}
                <input
                  aria-label="Carpeta nueva"
                  placeholder="+ nueva"
                  maxLength={40}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const f = e.currentTarget.value.trim();
                      if (f) setDraft((d) => ({ ...d, folder: f }));
                      e.currentTarget.value = "";
                    }
                  }}
                  onBlur={(e) => {
                    const f = e.currentTarget.value.trim();
                    if (f) setDraft((d) => ({ ...d, folder: f }));
                    e.currentTarget.value = "";
                  }}
                  style={{ color: textTheme, outline: `1px solid ${textTheme}40` }}
                  className="h-6 w-24 rounded-[3px] bg-transparent px-2 font-mono text-[11px] placeholder:opacity-50"
                />
                {draft.folder && !folders.includes(draft.folder) && (
                  <span className="font-mono text-[11px] opacity-70">→ “{draft.folder}” (nueva)</span>
                )}
              </div>

              {/* Barra Markdown */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPreview(false)}
                  style={!preview ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` }}
                  className="rounded-[3px] px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
                >
                  Escribir
                </button>
                <button
                  type="button"
                  onClick={() => setPreview(true)}
                  style={preview ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` }}
                  className="rounded-[3px] px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
                >
                  Vista previa
                </button>
                {!preview &&
                  [
                    [hist.undo, !hist.canUndo, "Deshacer (⌘/Ctrl + Z)", "Deshacer", IconArrowBackUp],
                    [hist.redo, !hist.canRedo, "Rehacer (⌘/Ctrl + Shift + Z)", "Rehacer", IconArrowForwardUp],
                  ].map(([fn, off, title, aria, Icon]) => (
                    <button key={aria} type="button" onClick={fn} disabled={off} title={title} aria-label={aria} style={{ color: textTheme }} className="h-6 min-w-6 rounded-[3px] px-1 opacity-70 hover:bg-white/10 hover:opacity-100 disabled:opacity-25">
                      <Icon size={14} />
                    </button>
                  ))}
                {!preview &&
                  MD_TOOLS.map((t) => (
                    <button
                      key={t.title}
                      type="button"
                      title={t.title}
                      aria-label={t.title}
                      onClick={() => {
                        const el = editorRef.current;
                        if (!el) return;
                        const { next, start, end } = t.run(el);
                        hist.apply(next, start, end);
                      }}
                      style={{ color: textTheme }}
                      className="h-6 min-w-6 rounded-[3px] px-1.5 font-mono text-[11px] font-bold opacity-70 hover:bg-white/10 hover:opacity-100"
                    >
                      {t.label}
                    </button>
                  ))}
                <span className="ml-auto font-mono text-[10px] opacity-50">Admite Markdown</span>
              </div>

              {preview ? (
                <div
                  style={{ "--theme": textTheme, borderColor: `${textTheme}60` }}
                  className={`min-h-[160px] max-h-[50vh] overflow-y-auto rounded-md border bg-black/30 p-3 text-sm leading-relaxed ${styles.scrollContainer}`}
                >
                  {draft.content ? <Markdown text={draft.content} color={textTheme} /> : <span className="opacity-40">Nada que mostrar</span>}
                </div>
              ) : (
              <div className="relative">
                <Textarea
                  ref={editorRef}
                  aria-label="Contenido"
                  rows={10}
                  value={draft.content}
                  {...hist.bind}
                  placeholder={"Escribe lo que quieras… admite Markdown:\n# Título  **negrita**  `código`\n```js\nconsole.log(\"hola\")\n```"}
                  style={{ "--theme": textTheme, color: "var(--ft-ink)", border: `1px solid ${textTheme}60` }}
                  className={`resize-y min-h-[160px] text-sm leading-relaxed ${styles.scrollContainer}`}
                />
                <span className="pointer-events-none absolute bottom-2 right-3 font-mono text-[10px] opacity-50">{draft.content.length}</span>
              </div>
              )}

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
                <Button onClick={save} className="ft-grad h-10 flex-1 md:flex-none md:w-40 font-bold" style={{ color: theme, backgroundColor: textTheme }}>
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
