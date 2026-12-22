"use client";
// Organizador de PDF 100% en el navegador (pdf.js para miniaturas, pdf-lib para
// escribir y fflate para el ZIP): no sube nada ni gasta cuota de Adobe.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileArchive,
  Loader2,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
} from "lucide-react";
import styles from "../style.module.css";
import { cn } from "@/lib/utils";

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

const uid = () => Math.random().toString(36).slice(2, 10);
const fmtBytes = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const baseName = (n) => n.replace(/\.pdf$/i, "");
const heavy = (on) => window.dispatchEvent(new CustomEvent("ft:heavy-task", { detail: on }));

async function renderPage(doc, index, rotate, targetWidth) {
  const page = await doc.getPage(index + 1);
  const rotation = (page.rotate + rotate) % 360;
  const base = page.getViewport({ scale: 1, rotation });
  const viewport = page.getViewport({ scale: targetWidth / base.width, rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  page.cleanup();
  return canvas;
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function PageThumb({ p, n, selected, active, big, docName, multiDoc, onSelect, onRotate, onRemove, textTheme }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.key });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
        outline: selected ? `2px solid ${textTheme}` : active ? `1px dashed ${textTheme}` : `1px solid ${textTheme}25`,
      }}
      className={cn("group relative flex flex-col gap-1 rounded-[4px] bg-black/40 p-1.5", isDragging && "opacity-70")}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => onSelect(p.key, e)}
        aria-label={`Página ${n}${selected ? " (seleccionada)" : ""}. Arrastra para mover`}
        aria-pressed={selected}
        className={cn("flex cursor-grab items-center justify-center overflow-hidden rounded-[2px] bg-white/5 active:cursor-grabbing", big ? "h-48" : "h-28")}
      >
        {p.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.thumb} alt="" draggable={false} className="max-h-full max-w-full object-contain shadow" style={{ transform: `rotate(${p.rotate - p.thumbRotate}deg)` }} />
        ) : (
          <Loader2 className="h-4 w-4 animate-spin opacity-40" />
        )}
      </button>
      <div className="flex items-center gap-1 font-mono text-[10px]">
        <span className="flex-1 truncate" title={multiDoc ? `${docName} · pág. ${p.index + 1}` : undefined}>
          <b>{n}</b>
          {multiDoc && <span className="opacity-50"> · {docName}</span>}
        </span>
        <button type="button" aria-label={`Girar página ${n} a la izquierda`} onClick={() => onRotate(p.key, -90)} className="rounded p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100">
          <RotateCcw className="h-3 w-3" />
        </button>
        <button type="button" aria-label={`Girar página ${n} a la derecha`} onClick={() => onRotate(p.key, 90)} className="rounded p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100">
          <RotateCw className="h-3 w-3" />
        </button>
        <button type="button" aria-label={`Quitar página ${n}`} onClick={() => onRemove(p.key)} className="rounded p-0.5 opacity-60 hover:bg-white/10 hover:opacity-100">
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </li>
  );
}

// Vista grande de la página activa (solo en modo ampliado)
function BigPreview({ page, doc, n, total, onPrev, onNext, textTheme }) {
  const holder = useRef(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!page || !doc || !holder.current) return;
    let cancelled = false;
    const el = holder.current;
    setBusy(true);
    const width = Math.min(1400, Math.max(300, el.clientWidth) * (window.devicePixelRatio || 1));
    renderPage(doc, page.index, page.rotate, width)
      .then((canvas) => {
        if (cancelled) return;
        canvas.style.maxWidth = "100%";
        canvas.style.maxHeight = "100%";
        canvas.style.objectFit = "contain";
        canvas.className = "shadow-lg";
        el.replaceChildren(canvas);
      })
      .catch(() => {})
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [page, doc]);
  if (!page) return <div className="flex flex-1 items-center justify-center font-mono text-xs opacity-40">Elige una página</div>;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between font-mono text-xs">
        <button type="button" aria-label="Página anterior" onClick={onPrev} disabled={n <= 1} className="rounded p-1 hover:bg-white/10 disabled:opacity-30">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span>
          Página <b>{n}</b> de {total}
          {busy && <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />}
        </span>
        <button type="button" aria-label="Página siguiente" onClick={onNext} disabled={n >= total} className="rounded p-1 hover:bg-white/10 disabled:opacity-30">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div ref={holder} style={{ outline: `1px solid ${textTheme}20` }} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[4px] bg-black/50 p-2" />
    </div>
  );
}

export default function PdfOrganizer({ theme, textTheme, expanded }) {
  const [docs, setDocs] = useState([]); // {id, name, size, bytes, pdf}
  const [pages, setPages] = useState([]); // {key, docId, index, rotate, thumb, thumbRotate}
  const [selected, setSelected] = useState(() => new Set());
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(null);
  const [split, setSplit] = useState({ mode: "each", n: 2 });
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);
  const lastClick = useRef(null);
  const thumbsRef = useRef([]);

  const docById = useMemo(() => Object.fromEntries(docs.map((d) => [d.id, d])), [docs]);

  // Liberar miniaturas y documentos al desmontar
  useEffect(
    () => () => {
      thumbsRef.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );
  useEffect(() => () => docs.forEach((d) => d.pdf.destroy?.()), []); // eslint-disable-line react-hooks/exhaustive-deps

  const addFiles = async (list) => {
    const files = [...(list || [])].filter((f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    if (!files.length) return toast.error("Elige archivos PDF");
    setBusy("Abriendo…");
    heavy(true);
    try {
      const pdfjs = await loadPdfjs();
      for (const file of files) {
        const bytes = await file.arrayBuffer();
        let pdf;
        try {
          pdf = await pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
        } catch (e) {
          toast.error(e?.name === "PasswordException" ? `${file.name}: está protegido con contraseña` : `${file.name}: no es un PDF válido`);
          continue;
        }
        const id = uid();
        const doc = { id, name: file.name, size: file.size, bytes, pdf };
        const newPages = Array.from({ length: pdf.numPages }, (_, i) => ({ key: `${id}-${i}`, docId: id, index: i, rotate: 0, thumb: null, thumbRotate: 0 }));
        setDocs((d) => [...d, doc]);
        setPages((p) => [...p, ...newPages]);
        setActive((a) => a ?? newPages[0]?.key ?? null);
        // Miniaturas en orden, sin bloquear la interfaz
        for (const np of newPages) {
          try {
            const canvas = await renderPage(pdf, np.index, 0, 220);
            const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.8));
            const url = URL.createObjectURL(blob);
            thumbsRef.current.push(url);
            setPages((p) => p.map((x) => (x.key === np.key ? { ...x, thumb: url } : x)));
          } catch {
            /* página dañada: queda sin miniatura */
          }
        }
      }
    } finally {
      heavy(false);
      setBusy(null);
    }
  };

  const onSelect = useCallback(
    (key, e) => {
      setActive(key);
      setSelected((prev) => {
        const next = new Set(prev);
        if (e.shiftKey && lastClick.current) {
          const a = pages.findIndex((p) => p.key === lastClick.current);
          const b = pages.findIndex((p) => p.key === key);
          const [from, to] = a < b ? [a, b] : [b, a];
          pages.slice(from, to + 1).forEach((p) => next.add(p.key));
        } else if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      lastClick.current = key;
    },
    [pages],
  );
  const rotate = useCallback((key, deg) => setPages((p) => p.map((x) => (x.key === key ? { ...x, rotate: (x.rotate + deg + 360) % 360 } : x))), []);
  const remove = useCallback((key) => {
    setPages((p) => p.filter((x) => x.key !== key));
    setSelected((s) => {
      const n = new Set(s);
      n.delete(key);
      return n;
    });
  }, []);

  const targets = selected.size ? pages.filter((p) => selected.has(p.key)) : pages;
  const rotateSel = (deg) => setPages((p) => p.map((x) => (selected.size === 0 || selected.has(x.key) ? { ...x, rotate: (x.rotate + deg + 360) % 360 } : x)));
  const removeSel = () => {
    setPages((p) => p.filter((x) => !selected.has(x.key)));
    setSelected(new Set());
  };
  const duplicateSel = () =>
    setPages((p) =>
      p.flatMap((x) => (selected.has(x.key) ? [x, { ...x, key: `${x.key}-${uid()}` }] : [x])),
    );
  const clearAll = () => {
    docs.forEach((d) => d.pdf.destroy?.());
    setDocs([]);
    setPages([]);
    setSelected(new Set());
    setActive(null);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active: a, over }) => {
    if (!over || a.id === over.id) return;
    setPages((p) => arrayMove(p, p.findIndex((x) => x.key === a.id), p.findIndex((x) => x.key === over.id)));
  };

  // Escribe un PDF con la lista de páginas dada
  const build = async (list, cache) => {
    const { PDFDocument, degrees } = await import("pdf-lib");
    const out = await PDFDocument.create();
    for (const p of list) {
      if (!cache[p.docId]) cache[p.docId] = await PDFDocument.load(docById[p.docId].bytes, { ignoreEncryption: true });
      const [copied] = await out.copyPages(cache[p.docId], [p.index]);
      if (p.rotate) copied.setRotation(degrees((copied.getRotation().angle + p.rotate) % 360));
      out.addPage(copied);
    }
    return out.save();
  };

  const outName = () => (docs.length === 1 ? baseName(docs[0].name) : "documento_unido");

  const exportPdf = async () => {
    if (!targets.length) return;
    setBusy("Generando PDF…");
    heavy(true);
    try {
      const bytes = await build(targets, {});
      const suffix = selected.size ? "_seleccion" : docs.length > 1 ? "" : "_editado";
      download(new Blob([bytes], { type: "application/pdf" }), `${outName()}${suffix}.pdf`);
      toast.success(`PDF listo (${targets.length} pág., ${fmtBytes(bytes.length)})`);
    } catch (e) {
      console.error(e);
      toast.error("No se pudo generar el PDF");
    } finally {
      heavy(false);
      setBusy(null);
    }
  };

  const exportSplit = async () => {
    if (!targets.length) return;
    let groups;
    if (split.mode === "each") groups = targets.map((p) => [p]);
    else if (split.mode === "count") {
      const n = Math.max(1, Number(split.n) || 1);
      groups = [];
      for (let i = 0; i < targets.length; i += n) groups.push(targets.slice(i, i + n));
    } else {
      // Por documento de origen, en el orden actual
      const by = new Map();
      targets.forEach((p) => by.set(p.docId, [...(by.get(p.docId) || []), p]));
      groups = [...by.values()];
    }
    setBusy(`Dividiendo en ${groups.length}…`);
    heavy(true);
    try {
      const { zipSync } = await import("fflate");
      const cache = {};
      const entries = {};
      const pad = String(groups.length).length;
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        const label =
          split.mode === "doc" ? baseName(docById[g[0].docId].name) : `${outName()}_${String(i + 1).padStart(pad, "0")}`;
        let name = `${label}.pdf`;
        let k = 2;
        while (entries[name]) name = `${label}_${k++}.pdf`;
        entries[name] = [await build(g, cache), { level: 0 }];
      }
      const zip = zipSync(entries);
      download(new Blob([zip], { type: "application/zip" }), `${outName()}_dividido.zip`);
      toast.success(`${groups.length} PDF en un ZIP (${fmtBytes(zip.length)})`);
    } catch (e) {
      console.error(e);
      toast.error("No se pudo dividir el PDF");
    } finally {
      heavy(false);
      setBusy(null);
    }
  };

  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  const activeIdx = pages.findIndex((p) => p.key === active);
  const activePage = pages[activeIdx] || null;

  const dropProps = {
    onDragOver: (e) => {
      if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
      e.preventDefault();
      setDrag(true);
    },
    onDragLeave: () => setDrag(false),
    onDrop: (e) => {
      e.preventDefault();
      setDrag(false);
      addFiles(e.dataTransfer.files);
    },
  };

  const fileInput = (
    <input ref={inputRef} type="file" hidden multiple accept=".pdf,application/pdf" onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
  );

  if (!pages.length) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          {...dropProps}
          style={{ borderColor: drag ? textTheme : `${textTheme}50` }}
          className={cn("ft-drop flex flex-col items-center justify-center gap-1 rounded-[4px] border-2 border-dashed bg-black/30 text-center", expanded ? "py-16" : "py-6")}
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin opacity-70" /> : <Upload className="h-5 w-5 opacity-70" />}
          <span className="text-sm font-semibold">{busy || "Suelta o elige uno o varios PDF"}</span>
          <span className="font-mono text-[10px] opacity-50">Se procesa en tu equipo · no gasta cuota</span>
        </button>
        {fileInput}
      </div>
    );
  }

  const grid = (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={pages.map((p) => p.key)} strategy={rectSortingStrategy}>
        <ul
          {...dropProps}
          style={drag ? { outline: `2px dashed ${textTheme}` } : undefined}
          className={cn("grid gap-2 p-0.5", expanded ? "grid-cols-[repeat(auto-fill,minmax(150px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(100px,1fr))]")}
          aria-label="Páginas: arrastra para reordenar"
        >
          {pages.map((p, i) => (
            <PageThumb
              key={p.key}
              p={p}
              n={i + 1}
              big={expanded}
              selected={selected.has(p.key)}
              active={expanded && p.key === active}
              docName={docById[p.docId]?.name}
              multiDoc={docs.length > 1}
              onSelect={onSelect}
              onRotate={rotate}
              onRemove={remove}
              textTheme={textTheme}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );

  const toolbar = (
    <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
      <button type="button" onClick={() => inputRef.current?.click()} style={chip(false)} className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold">
        <Upload className="h-3 w-3" /> Añadir PDF
      </button>
      <button
        type="button"
        onClick={() => setSelected(selected.size === pages.length ? new Set() : new Set(pages.map((p) => p.key)))}
        style={chip(false)}
        className="rounded-[3px] px-2 py-1"
      >
        {selected.size === pages.length ? "Ninguna" : "Todas"}
      </button>
      <button type="button" onClick={() => rotateSel(-90)} aria-label={selected.size ? "Girar selección a la izquierda" : "Girar todas a la izquierda"} style={chip(false)} className="rounded-[3px] p-1">
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={() => rotateSel(90)} aria-label={selected.size ? "Girar selección a la derecha" : "Girar todas a la derecha"} style={chip(false)} className="rounded-[3px] p-1">
        <RotateCw className="h-3.5 w-3.5" />
      </button>
      {selected.size > 0 && (
        <>
          <button type="button" onClick={duplicateSel} aria-label="Duplicar selección" style={chip(false)} className="rounded-[3px] p-1">
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={removeSel} aria-label="Quitar selección" style={chip(false)} className="rounded-[3px] p-1">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </>
      )}
      <span className="ml-auto opacity-60">
        {pages.length} pág.{selected.size ? ` · ${selected.size} sel.` : ""} · {docs.length} archivo{docs.length > 1 ? "s" : ""}
      </span>
      <button type="button" onClick={clearAll} style={chip(false)} className="rounded-[3px] px-2 py-1">
        Vaciar
      </button>
    </div>
  );

  const actions = (
    <div className={cn("flex flex-col gap-2", !expanded && "sticky bottom-0 -mx-3 -mb-3 bg-black/80 p-3")}>
      <button
        type="button"
        onClick={exportPdf}
        disabled={!!busy}
        style={{ backgroundColor: textTheme, color: theme }}
        className="flex h-9 items-center justify-center gap-2 rounded-[4px] text-sm font-semibold disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {busy || (selected.size ? `Extraer ${selected.size} pág. a PDF` : docs.length > 1 ? "Unir y descargar PDF" : "Descargar PDF")}
      </button>
      <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
        <span className="opacity-60">Dividir:</span>
        {[
          ["each", "Cada página"],
          ["count", "Cada N"],
          ...(docs.length > 1 ? [["doc", "Por archivo"]] : []),
        ].map(([v, l]) => (
          <button key={v} type="button" onClick={() => setSplit((s) => ({ ...s, mode: v }))} style={chip(split.mode === v)} className="rounded-[3px] px-2 py-1">
            {l}
          </button>
        ))}
        {split.mode === "count" && (
          <input
            type="number"
            min={1}
            value={split.n}
            onChange={(e) => setSplit((s) => ({ ...s, n: e.target.value }))}
            aria-label="Páginas por archivo"
            style={{ color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme }}
            className="h-6 w-14 rounded px-1"
          />
        )}
        <button type="button" onClick={exportSplit} disabled={!!busy} style={chip(false)} className="ml-auto flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold disabled:opacity-50">
          <FileArchive className="h-3.5 w-3.5" /> ZIP
        </button>
      </div>
      <p className="font-mono text-[10px] opacity-50">
        Clic: seleccionar · Mayús+clic: rango · Arrastra para reordenar{selected.size ? " · Se exporta solo la selección" : ""}
      </p>
    </div>
  );

  if (!expanded) {
    return (
      <div className="flex flex-col gap-2">
        {fileInput}
        {toolbar}
        {grid}
        {actions}
      </div>
    );
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)] gap-3">
      {fileInput}
      <div className="flex min-h-0 flex-col gap-2">
        {toolbar}
        <div className={cn("min-h-0 flex-1 overflow-y-auto pr-1", styles.scrollContainer)}>{grid}</div>
      </div>
      <div className="flex min-h-0 flex-col gap-3 border-l border-white/10 pl-3">
        <BigPreview
          page={activePage}
          doc={activePage ? docById[activePage.docId]?.pdf : null}
          n={activeIdx + 1}
          total={pages.length}
          onPrev={() => activeIdx > 0 && setActive(pages[activeIdx - 1].key)}
          onNext={() => activeIdx < pages.length - 1 && setActive(pages[activeIdx + 1].key)}
          textTheme={textTheme}
        />
        {actions}
      </div>
    </div>
  );
}
