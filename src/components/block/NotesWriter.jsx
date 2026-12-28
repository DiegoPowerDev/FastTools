"use client";
// Modo escritura de Notas (vista ampliada): explorador a la izquierda, editor
// Markdown al centro y vista previa en vivo con índice a la derecha. Guarda
// con el mismo setNotes que el explorador: nunca toca otras notas.
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  IconChevronDown,
  IconChevronRight,
  IconDeviceFloppy,
  IconEye,
  IconEyeOff,
  IconFileText,
  IconFilePlus,
  IconFolderFilled,
  IconListTree,
  IconMaximize,
  IconMinimize,
  IconSearch,
  IconStarFilled,
  IconTrash,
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
import { Button } from "../ui/button";
import styles from "../style.module.css";
import Markdown from "../Markdown";
import { hex, raw, isFilled, MD_TOOLS } from "./notesShared";
import { IconArrowBackUp, IconArrowForwardUp } from "@tabler/icons-react";
import { useTextHistory } from "@/hooks/useTextHistory";

const NO_FOLDER = "__none";

// Títulos (#, ##, ###) fuera de los bloques de código, con su línea
function outline(text = "") {
  const out = [];
  let inCode = false;
  text.split("\n").forEach((line, i) => {
    if (/^\s*```/.test(line)) inCode = !inCode;
    if (inCode) return;
    const m = line.match(/^(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (m) out.push({ level: m[1].length, text: m[2].replace(/[*_`~]/g, ""), line: i });
  });
  return out;
}

const words = (t = "") => (t.trim() ? t.trim().split(/\s+/).length : 0);

export default function NotesWriter({ notes, setNotes, folders, favorites, addFolder, theme, textTheme, initialIndex = null }) {
  const [index, setIndex] = useState(initialIndex);
  const [draft, setDraft] = useState(null); // { title, content, folder, color1, color2 }
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState({});
  const [showPreview, setShowPreview] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [pending, setPending] = useState(null); // acción a confirmar si hay cambios sin guardar
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editorRef = useRef(null);
  const [session, setSession] = useState(0); // cambia al abrir otra nota (historial nuevo)
  const hist = useTextHistory(draft?.content ?? "", (content) => setDraft((d) => (d ? { ...d, content } : d)), editorRef, session);
  const previewRef = useRef(null);

  const current = index != null ? notes[index] : null;
  const dirty =
    !!draft &&
    !!current &&
    (draft.title !== (current.title || "") ||
      draft.content !== (current.content || "") ||
      draft.folder !== (current.folder || "") ||
      raw(draft.color1) !== raw(current.color1) ||
      raw(draft.color2) !== raw(current.color2));

  const load = (i) => {
    const n = notes[i];
    if (!n) return;
    setIndex(i);
    setSession((k) => k + 1);
    setDraft({ title: n.title || "", content: n.content || "", folder: n.folder || "", color1: hex(n.color1, ""), color2: hex(n.color2, "") });
  };
  useEffect(() => {
    if (initialIndex != null) load(initialIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cambiar de nota sin perder lo escrito: pide confirmación si hay cambios
  const guard = (action) => (dirty ? setPending(() => action) : action());

  const openNote = (i) => guard(() => load(i));
  const newNote = (folder = "") =>
    guard(() => {
      const i = notes.findIndex((n) => !isFilled(n));
      if (i === -1) return toast.error(`Los ${notes.length} espacios de notas están ocupados`);
      setIndex(i);
      setSession((k) => k + 1);
      setDraft({ title: "", content: "", folder, color1: "", color2: "" });
      requestAnimationFrame(() => document.getElementById("ft-writer-title")?.focus());
    });

  const save = () => {
    if (index == null || !draft) return;
    if (!draft.title.trim()) return toast.error("Ponle un título a la nota");
    if (draft.folder) addFolder(draft.folder);
    setNotes(index, draft.title.trim(), draft.content, raw(draft.color1), raw(draft.color2), { folder: draft.folder });
    setDraft((d) => ({ ...d, title: d.title.trim() }));
    toast.success("Nota guardada", { id: "writer-save" });
  };
  const remove = () => {
    setNotes(index, "", "", "", "#FAFAFA", { folder: "" });
    setConfirmDelete(false);
    setIndex(null);
    setDraft(null);
    toast("Nota eliminada", { icon: "🗑️" });
  };

  // ⌘/Ctrl + S guarda
  const onKey = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
    }
  };

  // Avisar al cerrar la pestaña con cambios sin guardar
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const q = query.trim().toLowerCase();
  const tree = useMemo(() => {
    const filled = notes.map((n, i) => ({ n, i })).filter(({ n }) => isFilled(n) && (!q || `${n.title}\n${n.content}`.toLowerCase().includes(q)));
    const groups = new Map([[NO_FOLDER, []], ...folders.map((f) => [f, []])]);
    filled.forEach((x) => {
      const key = x.n.folder && groups.has(x.n.folder) ? x.n.folder : NO_FOLDER;
      groups.get(key).push(x);
    });
    // Favoritas primero
    const order = [...favorites, ...folders.filter((f) => !favorites.includes(f))];
    return [...order.map((f) => [f, groups.get(f) || []]), [NO_FOLDER, groups.get(NO_FOLDER)]];
  }, [notes, folders, favorites, q]);

  const toc = useMemo(() => outline(draft?.content), [draft?.content]);

  const jumpTo = (item, k) => {
    // Editor: mover el cursor a la línea del título
    const el = editorRef.current;
    if (el) {
      const lines = el.value.split("\n");
      const pos = lines.slice(0, item.line).reduce((s, l) => s + l.length + 1, 0);
      el.focus();
      el.setSelectionRange(pos, pos + lines[item.line].length);
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
      el.scrollTop = Math.max(0, item.line * lh - el.clientHeight / 3);
    }
    // Vista previa: el k-ésimo título
    const h = previewRef.current?.querySelectorAll('[role="heading"]')[k];
    if (h) previewRef.current.scrollTo({ top: h.offsetTop - 8, behavior: "smooth" });
  };

  const applyTool = (t) => {
    const el = editorRef.current;
    if (!el) return;
    const { next, start, end } = t.run(el);
    hist.apply(next, start, end);
  };

  const field = { color: textTheme, outline: `1px solid ${textTheme}40`, backgroundColor: theme };
  const iconBtn = "flex h-8 w-8 items-center justify-center rounded-[3px] transition-[transform,background-color] duration-150 hover:bg-white/10 active:scale-90";
  const noteColor = draft ? hex(draft.color2, textTheme) : textTheme;

  /* ---------- Explorador ---------- */
  const explorer = (
    <aside className="flex min-h-0 flex-col gap-2 border-r border-white/10 pr-3">
      <div className="relative">
        <IconSearch size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 opacity-50" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar notas…" aria-label="Buscar notas" style={field} className="h-8 w-full rounded pl-7 pr-2 font-mono text-xs placeholder:opacity-40" />
      </div>
      <button type="button" onClick={() => newNote("")} style={{ backgroundColor: textTheme, color: theme }} className="flex h-8 items-center justify-center gap-1.5 rounded font-mono text-[11px] font-bold uppercase">
        <IconFilePlus size={15} /> Nueva nota
      </button>
      <nav style={{ "--theme": textTheme }} className={`min-h-0 flex-1 overflow-y-auto pr-1 ${styles.scrollContainer}`} aria-label="Notas por carpeta">
        {tree.map(([f, items]) => {
          if (q && !items.length) return null;
          if (f === NO_FOLDER && !items.length) return null;
          const isOpen = !collapsed[f] || !!q;
          const label = f === NO_FOLDER ? "Sin carpeta" : f;
          return (
            <div key={f} className="mb-1">
              <div className="group flex items-center">
                <button type="button" onClick={() => setCollapsed((c) => ({ ...c, [f]: !c[f] }))} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-1 rounded-[3px] px-1 py-1 text-left font-mono text-[11px] font-bold uppercase hover:bg-white/5">
                  {isOpen ? <IconChevronDown size={13} className="shrink-0 opacity-60" /> : <IconChevronRight size={13} className="shrink-0 opacity-60" />}
                  {f === NO_FOLDER ? <IconFileText size={14} className="shrink-0 opacity-70" /> : <IconFolderFilled size={14} className="shrink-0" />}
                  <span className="truncate">{label}</span>
                  {favorites.includes(f) && <IconStarFilled size={10} className="shrink-0 text-ft-accent2" aria-label="Favorita" />}
                  <span className="ml-auto pl-1 opacity-50">{items.length}</span>
                </button>
                {f !== NO_FOLDER && (
                  <button type="button" onClick={() => newNote(f)} title={`Nueva nota en ${f}`} aria-label={`Nueva nota en ${f}`} className="rounded-[3px] p-1 opacity-0 transition-opacity hover:bg-white/10 focus:opacity-100 group-hover:opacity-70">
                    <IconFilePlus size={13} />
                  </button>
                )}
              </div>
              {isOpen &&
                items.map(({ n, i }) => (
                  <button
                    key={n.id ?? i}
                    type="button"
                    onClick={() => openNote(i)}
                    aria-current={i === index ? "true" : undefined}
                    style={i === index ? { backgroundColor: `${textTheme}22`, boxShadow: `inset 2px 0 0 ${textTheme}` } : undefined}
                    className="flex w-full items-center gap-1.5 rounded-[3px] py-1 pl-6 pr-1 text-left text-xs hover:bg-white/5"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: hex(n.color1, `${textTheme}50`) }} aria-hidden />
                    <span className="truncate">{n.title}</span>
                    {i === index && dirty && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: textTheme }} title="Sin guardar" />}
                  </button>
                ))}
            </div>
          );
        })}
      </nav>
    </aside>
  );

  /* ---------- Editor ---------- */
  const editor = draft ? (
    <section className={`flex min-h-0 flex-col gap-2 ${focusMode ? "mx-auto w-full max-w-3xl" : ""}`}>
      <div className="flex items-center gap-2">
        <input
          id="ft-writer-title"
          value={draft.title}
          onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
          maxLength={120}
          placeholder="Título de la nota"
          aria-label="Título"
          style={{ color: noteColor }}
          className="min-w-0 flex-1 bg-transparent text-xl font-bold outline-none placeholder:opacity-30"
        />
        <select
          value={draft.folder}
          onChange={(e) => setDraft((d) => ({ ...d, folder: e.target.value }))}
          aria-label="Carpeta"
          style={field}
          className="h-8 max-w-[160px] rounded px-1 font-mono text-[11px]"
        >
          <option value="">Sin carpeta</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-0.5 border-y border-white/10 py-1">
        <button type="button" onClick={hist.undo} disabled={!hist.canUndo} title="Deshacer (⌘/Ctrl + Z)" aria-label="Deshacer" className={`${iconBtn} disabled:opacity-25`}>
          <IconArrowBackUp size={16} />
        </button>
        <button type="button" onClick={hist.redo} disabled={!hist.canRedo} title="Rehacer (⌘/Ctrl + Shift + Z)" aria-label="Rehacer" className={`${iconBtn} disabled:opacity-25`}>
          <IconArrowForwardUp size={16} />
        </button>
        <span aria-hidden className="mx-0.5 h-4 w-px bg-white/15" />
        {MD_TOOLS.map((t) => (
          <button key={t.title} type="button" title={t.title} aria-label={t.title} onClick={() => applyTool(t)} className={`${iconBtn} w-auto min-w-8 px-1.5 font-mono text-xs font-bold`}>
            {t.label}
          </button>
        ))}
        <span className="flex-1" />
        <button type="button" onClick={() => setShowPreview((v) => !v)} aria-pressed={showPreview} title={showPreview ? "Ocultar vista previa" : "Mostrar vista previa"} aria-label={showPreview ? "Ocultar vista previa" : "Mostrar vista previa"} className={iconBtn}>
          {showPreview ? <IconEyeOff size={17} /> : <IconEye size={17} />}
        </button>
        <button type="button" onClick={() => setFocusMode((v) => !v)} aria-pressed={focusMode} title={focusMode ? "Salir del modo sin distracciones" : "Modo sin distracciones: solo el texto"} aria-label="Modo sin distracciones" className={iconBtn}>
          {focusMode ? <IconMinimize size={17} /> : <IconMaximize size={17} />}
        </button>
      </div>
      <textarea
        ref={editorRef}
        value={draft.content}
        {...hist.bind}
        aria-label="Contenido"
        spellCheck
        placeholder={"Escribe aquí… admite Markdown:\n# Título\n**negrita**  *cursiva*  `código`\n- [ ] tarea"}
        style={{ "--theme": textTheme, color: "var(--ft-ink)" }}
        className={`min-h-0 flex-1 resize-none rounded-[4px] bg-black/40 p-3 font-mono text-sm leading-relaxed outline-none placeholder:opacity-30 focus:shadow-[0_0_0_1px_var(--ft-text)] ${focusMode ? "text-base leading-loose" : ""} ${styles.scrollContainer}`}
      />
      <div className="flex items-center gap-3 font-mono text-[10px] opacity-80">
        <span>{words(draft.content)} palabras</span>
        <span>{draft.content.length} caracteres</span>
        <span className="opacity-60">⌘/Ctrl + S guarda</span>
        <span className="flex-1" />
        {current && isFilled(current) && (
          <button type="button" onClick={() => setConfirmDelete(true)} className="flex items-center gap-1 rounded-[3px] px-2 py-1 hover:bg-white/10" aria-label="Eliminar nota">
            <IconTrash size={13} /> Eliminar
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          style={{ backgroundColor: textTheme, color: theme }}
          className="flex items-center gap-1 rounded-[3px] px-3 py-1.5 text-[11px] font-bold uppercase disabled:opacity-40"
        >
          <IconDeviceFloppy size={14} /> {dirty ? "Guardar" : "Guardado"}
        </button>
      </div>
    </section>
  ) : (
    <section className="flex min-h-0 flex-col items-center justify-center gap-3 text-center font-mono text-xs opacity-60">
      <IconFileText size={40} />
      Elige una nota a la izquierda o crea una nueva
    </section>
  );

  /* ---------- Vista previa + índice ---------- */
  const preview = draft && showPreview && !focusMode && (
    <section className="flex min-h-0 flex-col gap-2 border-l border-white/10 pl-3">
      {toc.length > 1 && (
        <details open className="shrink-0 rounded-[4px] bg-black/30 px-2 py-1">
          <summary className="flex cursor-pointer items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider opacity-80">
            <IconListTree size={13} /> Índice · {toc.length}
          </summary>
          <ol style={{ "--theme": textTheme }} className={`max-h-32 overflow-y-auto py-1 ${styles.scrollContainer}`}>
            {toc.map((t, k) => (
              <li key={k}>
                <button type="button" onClick={() => jumpTo(t, k)} style={{ paddingLeft: (t.level - 1) * 12 }} className="w-full truncate rounded-[2px] py-0.5 text-left text-xs hover:bg-white/10">
                  {t.text}
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
      <div className="font-mono text-[10px] uppercase tracking-wider opacity-50">Vista previa</div>
      <div ref={previewRef} style={{ "--theme": textTheme, color: noteColor }} className={`relative min-h-0 flex-1 overflow-y-auto rounded-[4px] bg-black/30 p-3 text-sm ${styles.scrollContainer}`}>
        {draft.title && <div className="mb-2 text-xl font-bold">{draft.title}</div>}
        {draft.content.trim() ? <Markdown text={draft.content} color={noteColor} /> : <p className="opacity-40">La vista previa aparece mientras escribes.</p>}
      </div>
    </section>
  );

  const cols = focusMode ? "grid-cols-1" : draft && showPreview ? "grid-cols-[230px_minmax(0,1fr)_minmax(0,1fr)]" : "grid-cols-[230px_minmax(0,1fr)]";

  return (
    <div onKeyDown={onKey} style={{ backgroundColor: `${theme}90`, color: textTheme }} className={`grid min-h-0 flex-1 gap-3 p-3 ${cols}`}>
      {dirty && <span data-ft-unsaved hidden />}
      {!focusMode && explorer}
      {editor}
      {preview}

      <AlertDialog open={!!pending} onOpenChange={(v) => !v && setPending(null)}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar los cambios?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>La nota “{draft?.title || "sin título"}” tiene cambios sin guardar.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-transparent" style={{ color: textTheme, border: `1px solid ${textTheme}60` }}>
              Seguir editando
            </AlertDialogCancel>
            <Button
              variant="outline"
              className="h-10 bg-transparent font-bold"
              style={{ color: textTheme, border: `1px solid ${textTheme}60` }}
              onClick={() => {
                const a = pending;
                setPending(null);
                a?.();
              }}
            >
              Descartar
            </Button>
            <Button
              className="ft-grad h-10 font-bold"
              style={{ backgroundColor: textTheme, color: theme }}
              onClick={() => {
                const a = pending;
                if (!draft?.title.trim()) {
                  setPending(null);
                  return toast.error("Ponle un título a la nota");
                }
                save();
                setPending(null);
                a?.();
              }}
            >
              Guardar y seguir
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la nota?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Se borrará “{current?.title}”. No se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-transparent" style={{ color: textTheme, border: `1px solid ${textTheme}60` }}>
              Cancelar
            </AlertDialogCancel>
            <Button variant="destructive" className="h-10 font-bold" onClick={remove}>
              Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
