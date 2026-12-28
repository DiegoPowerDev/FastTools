import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import styles from "../style.module.css";
import { cn } from "@/lib/utils";
import {
  IconArrowBackUp,
  IconCheck,
  IconClockPlus,
  IconCopy,
  IconDeviceFloppy,
  IconDownload,
  IconLoader2,
  IconNote,
  IconPencil,
  IconPhotoPlus,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { useFireStore } from "@/store/fireStore";
import { useClock } from "@/hooks/useClock";
import toast from "react-hot-toast";
import { TimePicker } from "../ui/timePicker";
import Linkified from "../Linkified";
import { FREQ, STREAK_TIERS, downloadFile, fmtDate, relative, streakInfo, taskStatus } from "./taskUtils";

const POSTPONE = [
  { label: "+1 h", ms: 36e5 },
  { label: "+1 día", ms: 864e5 },
  { label: "+1 semana", ms: 7 * 864e5 },
];

const safeName = (s) => (s || "imagen").replace(/[\\/:*?"<>|]/g, "_");

/* ---------- detalle ---------- */
export default function TaskDialog({ task, open, setOpen }) {
  const { theme, textTheme, deleteTask, addNote, deleteNote, completeTask, restoreTask, updateEndDateTask, updateTask, addSubtask, toggleSubtask, deleteSubtask } = useFireStore();
  const now = useClock(30000);
  const st = taskStatus(task, now);
  const done = st.key === "completed";
  const [tab, setTab] = useState("detalle");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: task.name ?? "", descrition: task.descrition ?? "" });
  const [dateOpen, setDateOpen] = useState(false);
  const [newEnd, setNewEnd] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [zoom, setZoom] = useState(null); // { url, name }
  const [viewNote, setViewNote] = useState(null);
  const [noteToDelete, setNoteToDelete] = useState(null);

  const notes = [...(task.notes ?? [])].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

  const saveEdit = () => {
    if (!draft.name.trim()) return toast.error("El nombre no puede quedar vacío");
    updateTask(task.id, { name: draft.name.trim(), descrition: draft.descrition });
    setEditing(false);
    toast.success("Tarea actualizada");
  };

  const setEnd = (date) => {
    if (!date || date <= new Date()) return toast.error("La fecha de fin debe ser posterior a la hora actual");
    updateEndDateTask(task.id, date);
    toast.success(`Nueva fecha: ${fmtDate(date)}`);
  };

  const postpone = (ms) => setEnd(new Date(Math.max(Date.now(), st.end?.getTime() ?? Date.now()) + ms));

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(`${task.name}\n\n${task.descrition ?? ""}`.trim());
      toast.success("Copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const box = { border: `1px solid ${textTheme}40`, backgroundColor: "#00000055" };
  const btn = { color: textTheme, border: `1px solid ${textTheme}60` };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        style={{ color: textTheme, backgroundColor: theme, border: `2px solid ${st.color}` }}
        className={cn(styles.scrollContainer, "max-w-4xl max-h-[92dvh] overflow-y-auto flex flex-col gap-4 p-4 md:p-6")}
      >
        <DialogHeader className="gap-2">
          {editing ? (
            <Input
              aria-label="Nombre de la tarea"
              autoFocus
              value={draft.name}
              maxLength={120}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && saveEdit()}
              style={{ color: textTheme, borderColor: `${textTheme}60` }}
              className="text-center text-lg font-bold"
            />
          ) : (
            <DialogTitle className={cn("text-center text-xl font-bold uppercase", done && "line-through decoration-2")}>{task.name}</DialogTitle>
          )}
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] uppercase tracking-wider">
              <span className="rounded-[3px] px-2 py-0.5 font-bold text-black" style={{ backgroundColor: st.color }}>
                {st.label}
              </span>
              <span className="rounded-[3px] px-2 py-0.5" style={{ border: `1px solid ${textTheme}50`, color: textTheme }}>
                {FREQ[task.frequency]?.label ?? FREQ.none.label}
              </span>
            </div>
          </DialogDescription>
          {/* Pestañas en móvil */}
          <div className="flex justify-center gap-2 md:hidden" role="tablist">
            {[
              ["detalle", "Detalle"],
              ["notas", `Notas (${notes.length})`],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                style={tab === id ? { color: theme, backgroundColor: textTheme } : btn}
                className="rounded-[4px] px-4 py-1.5 text-xs font-bold uppercase"
              >
                {label}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-2">
          {/* ---- Detalle ---- */}
          <section className={cn(tab === "detalle" ? "flex" : "hidden md:flex", "flex-col gap-4")}>
            {task.image && (
              <button type="button" onClick={() => setZoom({ url: task.image, name: task.name })} className="group overflow-hidden rounded-[6px]" style={box}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="mx-auto max-h-[24vh] max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]" src={task.image} alt={task.name} />
              </button>
            )}

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="ft-section-label !mb-0">Descripción</span>
                <div className="flex gap-1">
                  {!editing && (
                    <button type="button" title="Copiar" aria-label="Copiar descripción" onClick={copyText} className="rounded-[3px] p-1 opacity-60 transition-opacity hover:opacity-100">
                      <IconCopy size={16} />
                    </button>
                  )}
                  {editing ? (
                    <>
                      <button type="button" title="Cancelar" aria-label="Cancelar edición" onClick={() => { setDraft({ name: task.name ?? "", descrition: task.descrition ?? "" }); setEditing(false); }} className="rounded-[3px] p-1 opacity-60 hover:opacity-100">
                        <IconX size={16} />
                      </button>
                      <button type="button" title="Guardar" aria-label="Guardar cambios" onClick={saveEdit} className="rounded-[3px] p-1 opacity-80 hover:opacity-100">
                        <IconDeviceFloppy size={16} />
                      </button>
                    </>
                  ) : (
                    <button type="button" title="Editar nombre y descripción" aria-label="Editar tarea" onClick={() => setEditing(true)} className="rounded-[3px] p-1 opacity-60 transition-opacity hover:opacity-100">
                      <IconPencil size={16} />
                    </button>
                  )}
                </div>
              </div>
              {editing ? (
                <Textarea
                  aria-label="Descripción"
                  rows={6}
                  value={draft.descrition}
                  onChange={(e) => setDraft((d) => ({ ...d, descrition: e.target.value }))}
                  onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && saveEdit()}
                  style={{ color: "var(--ft-ink)", borderColor: `${textTheme}60`, "--theme": textTheme }}
                  className={cn(styles.scrollContainer, "resize-none")}
                />
              ) : (
                <div style={{ ...box, "--theme": textTheme, color: "var(--ft-ink)" }} className={cn(styles.scrollContainer, "max-h-48 min-h-16 overflow-y-auto whitespace-pre-wrap break-words rounded-[4px] p-2 text-sm")}>
                  {task.descrition ? <Linkified text={task.descrition} color={textTheme} /> : <span className="opacity-40">Sin descripción</span>}
                </div>
              )}
            </div>

            {/* Subtareas */}
            <Subtasks
              task={task}
              add={(text) => addSubtask(task.id, text)}
              toggle={(id) => toggleSubtask(task.id, id)}
              remove={(id) => deleteSubtask(task.id, id)}
              textTheme={textTheme}
              theme={theme}
              box={box}
            />

            {/* Racha (rutinas) */}
            <Streak task={task} box={box} />

            {/* Tiempo */}
            <div className="flex flex-col gap-2 rounded-[6px] p-3" style={box}>
              <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider opacity-60">
                <span>Inicio</span>
                <span>Fin</span>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span>{fmtDate(st.start)}</span>
                <span className="flex items-center gap-1 text-right">
                  {fmtDate(st.end)}
                  {!done && (
                    <button type="button" title="Cambiar fecha de fin" aria-label="Cambiar fecha de fin" onClick={() => setDateOpen(true)} className="rounded-[3px] p-0.5 opacity-60 transition-transform hover:scale-110 hover:opacity-100">
                      <IconPencil size={14} />
                    </button>
                  )}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full origin-left rounded-full transition-transform duration-700" style={{ backgroundColor: st.color, transform: `scaleX(${done ? 1 : st.pct})` }} />
              </div>
              <div className="flex items-center justify-between font-mono text-xs">
                <span style={{ color: st.color }}>
                  {done ? "Completada" : st.key === "expired" ? `Venció ${relative(st.end, now)}` : `Vence ${relative(st.end, now)}`}
                </span>
                {!done && <span className="opacity-60">{Math.round(st.pct * 100)}% del tiempo</span>}
              </div>
              {!done && (
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  <IconClockPlus size={16} className="opacity-60" />
                  {POSTPONE.map((p) => (
                    <button key={p.label} type="button" onClick={() => postpone(p.ms)} style={btn} className="rounded-[4px] px-2 py-1 font-mono text-[11px] transition-transform duration-150 hover:-translate-y-0.5 active:scale-95">
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {done ? (
                <Button
                  onClick={() => {
                    restoreTask(task.id);
                    toast.success("Tarea restaurada");
                  }}
                  style={btn}
                  variant="ghost"
                  className="h-10 font-bold"
                >
                  <IconArrowBackUp size={18} /> Restaurar
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    completeTask(task.id);
                    setOpen(false);
                    toast.success("¡Tarea completada!", { icon: "✅" });
                  }}
                  style={{ color: theme, backgroundColor: textTheme }}
                  className="h-10 font-bold transition-transform active:scale-95"
                >
                  <IconCheck size={18} /> Completar
                </Button>
              )}
              <Button variant="destructive" className="h-10 font-bold" onClick={() => setConfirmDelete(true)}>
                <IconTrash size={18} /> Eliminar
              </Button>
            </div>
          </section>

          {/* ---- Notas ---- */}
          <section className={cn(tab === "notas" ? "flex" : "hidden md:flex", "min-h-0 flex-col gap-3")}>
            <span className="ft-section-label !mb-0">Notas · {notes.length}</span>
            <NoteForm taskId={task.id} addNote={addNote} textTheme={textTheme} theme={theme} />
            <div style={{ "--theme": textTheme }} className={cn(styles.scrollContainer, "flex max-h-[44vh] flex-col gap-2 overflow-y-auto pr-1")}>
              {notes.length === 0 && <p className="py-6 text-center font-mono text-xs opacity-40">Aún no hay notas</p>}
              {notes.map((note, i) => (
                <motion.button
                  type="button"
                  key={note.id ?? `${note.createdAt}-${i}`}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(i, 10) * 0.02 }}
                  onClick={() => setViewNote(note)}
                  style={box}
                  className="group flex w-full items-center gap-3 rounded-[6px] p-2 text-left transition-transform duration-150 hover:-translate-y-0.5"
                >
                  {note.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={note.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-[4px] object-cover" />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] bg-white/5">
                      <IconNote size={18} className="opacity-60" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{note.title || (note.text || "").split("\n")[0] || "Nota"}</span>
                    <span className="block font-mono text-[10px] opacity-50">{note.createdAt ? `${fmtDate(new Date(note.createdAt))} · ${relative(new Date(note.createdAt), now)}` : ""}</span>
                  </span>
                </motion.button>
              ))}
            </div>
          </section>
        </div>

        {/* Cambiar fecha de fin */}
        <Dialog open={dateOpen} onOpenChange={setDateOpen}>
          <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `2px solid ${st.color}` }} className="w-auto">
            <DialogTitle className="text-center uppercase">Cambiar fecha de fin</DialogTitle>
            <DialogDescription className="text-center font-mono text-xs" style={{ color: `${textTheme}90` }}>
              Ahora: {fmtDate(st.end)}
            </DialogDescription>
            <div className="flex flex-col items-center gap-4 p-2">
              <TimePicker initial={st.end > now ? st.end : null} setNewDate={setNewEnd} />
              <Button
                style={{ color: theme, backgroundColor: textTheme }}
                onClick={() => {
                  if (!newEnd || newEnd <= new Date()) return toast.error("La fecha de fin debe ser posterior a la hora actual");
                  setEnd(newEnd);
                  setDateOpen(false);
                }}
                className="h-10 w-full font-bold"
              >
                <IconDeviceFloppy size={18} /> Guardar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Ver nota */}
        <Dialog open={!!viewNote} onOpenChange={(v) => !v && setViewNote(null)}>
          <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className={cn(styles.scrollContainer, "max-w-xl max-h-[90dvh] overflow-y-auto flex flex-col gap-3")}>
            <DialogHeader>
              <DialogTitle className="text-center font-bold uppercase">{viewNote?.title || "Nota"}</DialogTitle>
              <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}90` }}>
                {viewNote?.createdAt ? fmtDate(new Date(viewNote.createdAt)) : ""}
              </DialogDescription>
            </DialogHeader>
            {viewNote?.imageUrl && (
              <button type="button" onClick={() => setZoom({ url: viewNote.imageUrl, name: viewNote.title })} className="group overflow-hidden rounded-[6px]" style={box}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="mx-auto max-h-60 max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]" src={viewNote.imageUrl} alt={viewNote.title || "Imagen de la nota"} />
              </button>
            )}
            {viewNote?.text && (
              <div style={{ ...box, "--theme": textTheme }} className={cn(styles.scrollContainer, "max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-[4px] p-2 text-sm")}>
                <Linkified text={viewNote.text} color={textTheme} />
              </div>
            )}
            <div className="flex gap-2">
              {viewNote?.id && (
                <Button variant="destructive" className="h-10 font-bold" onClick={() => setNoteToDelete(viewNote)}>
                  <IconTrash size={18} /> Eliminar
                </Button>
              )}
              <DialogClose style={{ color: theme, backgroundColor: textTheme }} className="h-10 flex-1 rounded-[4px] font-bold transition-opacity hover:opacity-90">
                Cerrar
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>

        {/* Imagen ampliada */}
        <Dialog open={!!zoom} onOpenChange={(v) => !v && setZoom(null)}>
          <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="h-fit w-fit max-w-[95vw]">
            <DialogTitle className="sr-only">Imagen</DialogTitle>
            <DialogDescription className="sr-only">Vista ampliada</DialogDescription>
            {zoom && (
              <div className="flex flex-col items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="max-h-[78vh] max-w-full object-contain" src={zoom.url} alt={zoom.name || "Imagen"} />
                <Button variant="ghost" onClick={() => downloadFile(zoom.url, safeName(zoom.name)).catch(() => toast.error("No se pudo descargar"))} style={btn}>
                  <IconDownload size={18} /> Descargar
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Confirmar eliminar tarea */}
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar “{task.name}”?</AlertDialogTitle>
              <AlertDialogDescription style={{ color: `${textTheme}b0` }}>
                Se borrarán la tarea, sus {notes.length} notas y sus imágenes. Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-transparent" style={btn}>
                Cancelar
              </AlertDialogCancel>
              <Button
                variant="destructive"
                className="h-10 font-bold"
                onClick={async () => {
                  setConfirmDelete(false);
                  setOpen(false);
                  await deleteTask(task.id);
                  toast.success("Tarea eliminada");
                }}
              >
                Eliminar
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Confirmar eliminar nota */}
        <AlertDialog open={!!noteToDelete} onOpenChange={(v) => !v && setNoteToDelete(null)}>
          <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar la nota “{noteToDelete?.title || "sin título"}”?</AlertDialogTitle>
              <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Esta acción no se puede deshacer.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-transparent" style={btn}>
                Cancelar
              </AlertDialogCancel>
              <Button
                variant="destructive"
                className="h-10 font-bold"
                onClick={async () => {
                  const n = noteToDelete;
                  setNoteToDelete(null);
                  setViewNote(null);
                  try {
                    await deleteNote(task.id, n.id);
                    toast.success("Nota eliminada");
                  } catch {
                    toast.error("No se pudo eliminar la nota");
                  }
                }}
              >
                Eliminar
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- formulario de nota ---------- */
function NoteForm({ taskId, addNote, textTheme, theme }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [image, setImage] = useState(null); // { file, url }
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const ref = useRef(null);

  const takeImage = (file) => {
    if (!file?.type?.startsWith("image/")) return toast.error("Selecciona un archivo de imagen válido");
    setExpanded(true);
    setImage((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return { file, url: URL.createObjectURL(file) };
    });
  };

  useEffect(() => {
    const onPaste = (e) => {
      if (!ref.current?.contains(e.target)) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        takeImage(item.getAsFile());
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const reset = () => {
    setTitle("");
    setText("");
    if (image) URL.revokeObjectURL(image.url);
    setImage(null);
    setExpanded(false);
  };

  const submit = async () => {
    if (busy) return;
    if (!title.trim() && !text.trim() && !image) return toast.error("Escribe algo o agrega una imagen");
    setBusy(true);
    try {
      await addNote(taskId, { title: title.trim(), text, image: image?.file ?? null });
      toast.success("Nota agregada");
      reset();
    } catch {
      toast.error("No se pudo agregar la nota");
    } finally {
      setBusy(false);
    }
  };

  const field = { color: textTheme, borderColor: `${textTheme}50`, "--theme": textTheme };

  return (
    <div
      ref={ref}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        takeImage(e.dataTransfer.files?.[0]);
      }}
      className="flex flex-col gap-2 rounded-[6px] p-2"
      style={{ border: `1px dashed ${textTheme}50` }}
    >
      <div className="flex gap-2">
        <Input
          aria-label="Título de la nota"
          placeholder="Nueva nota…"
          value={title}
          maxLength={120}
          onFocus={() => setExpanded(true)}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          style={field}
        />
        <label htmlFor={`note-img-${taskId}`} title="Agregar imagen (o pégala)" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[3px] transition-transform hover:scale-105" style={{ border: `1px solid ${textTheme}50` }}>
          <IconPhotoPlus size={18} />
        </label>
        <input id={`note-img-${taskId}`} type="file" accept="image/*" className="hidden" onChange={(e) => takeImage(e.target.files?.[0])} />
      </div>
      {expanded && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-2">
          <Textarea
            aria-label="Comentario"
            placeholder="Comentario (opcional) · ⌘/Ctrl + Enter para agregar"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && submit()}
            style={{ ...field, color: "var(--ft-ink)" }}
            className={cn(styles.scrollContainer, "resize-none")}
          />
          {image && (
            <div className="relative w-fit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt="Vista previa" className="max-h-32 rounded-[4px] object-contain" />
              <button type="button" aria-label="Quitar imagen" onClick={() => { URL.revokeObjectURL(image.url); setImage(null); }} className="absolute right-1 top-1 rounded-full bg-black/80 p-0.5">
                <IconX size={14} />
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="h-9" style={{ color: textTheme }} onClick={reset} disabled={busy}>
              Cancelar
            </Button>
            <Button type="button" onClick={submit} disabled={busy} style={{ color: theme, backgroundColor: textTheme }} className="h-9 flex-1 font-bold">
              {busy ? <IconLoader2 size={16} className="animate-spin" /> : <IconNote size={16} />}
              {busy ? "Guardando…" : "Agregar nota"}
            </Button>
          </div>
        </motion.div>
      )}
    </div>
  );
}

/* ---------- subtareas ---------- */
function Subtasks({ task, add, toggle, remove, textTheme, theme, box }) {
  const [text, setText] = useState("");
  const subs = task.subtasks ?? [];
  const doneCount = subs.filter((s) => s.done).length;
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    add(t.slice(0, 200));
    setText("");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="ft-section-label !mb-0">Subtareas</span>
        {subs.length > 0 && (
          <span className="font-mono text-[11px] opacity-60">
            {doneCount}/{subs.length}
          </span>
        )}
      </div>
      {subs.length > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full origin-left bg-[#4ade80] transition-transform duration-300" style={{ transform: `scaleX(${doneCount / subs.length})` }} />
        </div>
      )}
      <ul className="flex flex-col gap-1">
        {subs.map((s) => (
          <li key={s.id} className="group flex items-center gap-2 rounded-[4px] px-2 py-1" style={box}>
            <button
              type="button"
              role="checkbox"
              aria-checked={!!s.done}
              aria-label={s.done ? `Marcar “${s.text}” como pendiente` : `Completar “${s.text}”`}
              onClick={() => toggle(s.id)}
              style={{ borderColor: textTheme, backgroundColor: s.done ? "#4ade80" : "transparent" }}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition-transform active:scale-90"
            >
              {s.done && <IconCheck size={12} stroke={3.5} className="text-black" />}
            </button>
            <span className={cn("flex-1 break-words text-sm", s.done && "line-through opacity-50")}>{s.text}</span>
            <button
              type="button"
              aria-label={`Quitar subtarea “${s.text}”`}
              onClick={() => remove(s.id)}
              className="opacity-0 transition-opacity group-hover:opacity-60 hover:!opacity-100 focus:opacity-100"
            >
              <IconX size={14} />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-1">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          maxLength={200}
          placeholder="Agregar subtarea y pulsar Enter"
          aria-label="Nueva subtarea"
          style={{ color: textTheme, border: `1px solid ${textTheme}40` }}
          className="h-8 flex-1 rounded-[4px] bg-black/30 px-2 text-sm outline-none placeholder:opacity-40"
        />
        <button type="button" onClick={submit} disabled={!text.trim()} style={{ color: theme, backgroundColor: textTheme }} className="h-8 rounded-[4px] px-3 text-xs font-bold disabled:opacity-40">
          +
        </button>
      </div>
    </div>
  );
}

/* ---------- racha (estilo logro) ---------- */
function Streak({ task, box }) {
  const info = streakInfo(task);
  if (!info) return null;
  const color = info.tier?.color ?? "#fb923c";
  return (
    <div className="flex items-center gap-3 rounded-[6px] p-3" style={box}>
      <span
        className="flex h-12 w-12 shrink-0 -skew-x-6 items-center justify-center font-mono text-lg font-black text-black"
        style={{ backgroundColor: info.streak ? color : "#3f3f46", boxShadow: "inset -2px -2px 0 rgba(0,0,0,0.35), inset 2px 2px 0 rgba(255,255,255,0.25)" }}
      >
        ×{info.streak}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-sm font-extrabold uppercase" style={{ color: info.streak ? color : undefined }}>
          {info.streak ? `Racha: ${info.text}` : "Sin racha todavía"}
          {info.tier && <span className="ml-1 opacity-80">· {info.tier.label}</span>}
        </div>
        <div className="font-mono text-[10px] opacity-60">
          Mejor: {info.best} {info.unit}
          {info.next && ` · ${info.next.label} a los ${info.next.min}`}
        </div>
        <div className="mt-1 flex gap-1">
          {[...STREAK_TIERS].reverse().map((t) => (
            <span
              key={t.label}
              title={`${t.label}: ${t.min} ${info.unit} seguidas`}
              className="h-1.5 flex-1 -skew-x-12"
              style={{ backgroundColor: info.best >= t.min ? t.color : "#ffffff20" }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
