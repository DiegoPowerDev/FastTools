"use client";
// Cola de imágenes para procesar en lote (en el navegador) y descargar en ZIP.
// Cada herramienta aporta su `process(file, signal)` y sus opciones.
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { IconCheck, IconDownload, IconFileZip, IconLoader2, IconPhotoPlus, IconX } from "@tabler/icons-react";
import styles from "../style.module.css";
import ZoomView, { CHECKER } from "./ZoomView";

const fmt = (n) => (n == null ? "—" : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(2)} MB`);
const uid = () => Math.random().toString(36).slice(2, 10);
const heavy = (on) => window.dispatchEvent(new CustomEvent("ft:heavy-task", { detail: on }));

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Carga un archivo como bitmap respetando la orientación EXIF
export async function loadBitmap(file) {
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

export function canvasToBlob(canvas, type, quality) {
  return new Promise((r) => canvas.toBlob(r, type, quality));
}

export const baseName = (name) => (name || "imagen").replace(/\.[^/.]+$/, "");

export default function ImageBatch({
  theme,
  textTheme,
  process,
  options,
  zipName = "imagenes",
  expanded = false,
  checker = false,
  hint,
  settingsKey,
}) {
  const [items, setItems] = useState([]); // {id, file, url, status, out:{blob,url,name}, error}
  const [running, setRunning] = useState(false);
  const [active, setActive] = useState(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [drag, setDrag] = useState(false);
  const [dims, setDims] = useState(null);
  const abort = useRef(null);
  const inputRef = useRef(null);
  const urls = useRef(new Set());

  const track = (u) => (urls.current.add(u), u);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Si cambian las opciones, lo ya hecho queda pendiente de nuevo
  const prevKey = useRef(settingsKey);
  useEffect(() => {
    if (prevKey.current === settingsKey) return;
    prevKey.current = settingsKey;
    setItems((list) => list.map((it) => (it.status === "done" || it.status === "error" ? { ...it, status: "stale" } : it)));
  }, [settingsKey]);

  const add = (list) => {
    const files = [...(list || [])].filter((f) => f.type?.startsWith("image/") && !/icon/.test(f.type));
    if (!files.length) return toast.error("Elige imágenes");
    const next = files.map((file) => ({ id: uid(), file, url: track(URL.createObjectURL(file)), status: "queued" }));
    setItems((l) => [...l, ...next]);
    setActive((a) => a ?? next[0].id);
  };

  const run = async () => {
    const todo = items.filter((it) => it.status !== "done");
    if (!todo.length) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning(true);
    heavy(true);
    let ok = 0;
    try {
      for (const it of todo) {
        if (ctrl.signal.aborted) break;
        setItems((l) => l.map((x) => (x.id === it.id ? { ...x, status: "working" } : x)));
        try {
          const { blob, name } = await process(it.file, ctrl.signal);
          if (ctrl.signal.aborted) break;
          const out = { blob, name, url: track(URL.createObjectURL(blob)) };
          setItems((l) => l.map((x) => (x.id === it.id ? { ...x, status: "done", out, error: null } : x)));
          ok++;
        } catch (e) {
          if (ctrl.signal.aborted) break;
          setItems((l) => l.map((x) => (x.id === it.id ? { ...x, status: "error", error: e?.message || "Error" } : x)));
        }
      }
    } finally {
      heavy(false);
      setRunning(false);
      setItems((l) => l.map((x) => (x.status === "working" ? { ...x, status: "queued" } : x)));
      if (ctrl.signal.aborted) toast("Lote cancelado");
      else if (ok) toast.success(ok > 1 ? `${ok} imágenes listas` : "1 imagen lista");
    }
  };

  const done = items.filter((it) => it.status === "done");
  const zip = async () => {
    if (!done.length) return;
    const { zipSync } = await import("fflate");
    const entries = {};
    for (const it of done) {
      let name = it.out.name;
      const [stem, ext] = [name.replace(/\.[^.]+$/, ""), name.split(".").pop()];
      let k = 2;
      while (entries[name]) name = `${stem}_${k++}.${ext}`;
      entries[name] = [new Uint8Array(await it.out.blob.arrayBuffer()), { level: 0 }];
    }
    const data = zipSync(entries);
    downloadBlob(new Blob([data], { type: "application/zip" }), `${zipName}.zip`);
  };

  const remove = (id) => {
    setItems((l) => l.filter((x) => x.id !== id));
    if (active === id) setActive(null);
  };

  const before = items.reduce((a, it) => a + (it.status === "done" ? it.file.size : 0), 0);
  const after = done.reduce((a, it) => a + it.out.blob.size, 0);
  const current = items.find((it) => it.id === active) || null;
  const shownUrl = current ? (current.out && !showOriginal ? current.out.url : current.url) : null;

  useEffect(() => {
    if (!shownUrl) return setDims(null);
    const img = new Image();
    img.onload = () => setDims([img.naturalWidth, img.naturalHeight]);
    img.src = shownUrl;
  }, [shownUrl]);

  const chip = { color: textTheme, outline: `1px solid ${textTheme}40` };
  const primary = { backgroundColor: textTheme, color: theme };

  const list = (
    <ul className="flex flex-col gap-1">
      {items.map((it) => (
        <li
          key={it.id}
          style={{ outline: it.id === active ? `1px solid ${textTheme}` : undefined }}
          className="flex items-center gap-2 rounded-[3px] bg-black/40 p-1 font-mono text-[11px]"
        >
          <button type="button" onClick={() => setActive(it.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={`Ver ${it.file.name}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={it.out?.url || it.url} alt="" className="h-9 w-9 shrink-0 rounded-[2px] object-cover" style={checker ? CHECKER : undefined} />
            <span className="min-w-0 flex-1">
              <span className="block truncate" title={it.file.name}>{it.file.name}</span>
              <span className="opacity-60">
                {fmt(it.file.size)}
                {it.status === "done" && (
                  <>
                    {" → "}
                    {fmt(it.out.blob.size)}
                  </>
                )}
                {it.status === "error" && <span className="text-red-400"> · {it.error}</span>}
                {it.status === "stale" && <span className="opacity-80"> · opciones cambiadas</span>}
              </span>
            </span>
          </button>
          {it.status === "working" && <IconLoader2 size={16} className="shrink-0 animate-spin" aria-label="Procesando" />}
          {it.status === "done" && (
            <>
              <IconCheck size={14} className="shrink-0 text-green-400" aria-label="Lista" />
              <button type="button" aria-label={`Descargar ${it.out.name}`} onClick={() => downloadBlob(it.out.blob, it.out.name)} className="shrink-0 rounded p-1 opacity-70 hover:bg-white/10 hover:opacity-100">
                <IconDownload size={14} />
              </button>
            </>
          )}
          <button type="button" aria-label={`Quitar ${it.file.name}`} disabled={running} onClick={() => remove(it.id)} className="shrink-0 rounded p-1 opacity-60 hover:bg-white/10 hover:opacity-100 disabled:opacity-20">
            <IconX size={14} />
          </button>
        </li>
      ))}
    </ul>
  );

  const pending = items.filter((it) => it.status !== "done").length;
  const controls = (
    <div className="flex flex-col gap-2">
      {options}
      <div className="flex gap-2">
        {running ? (
          <button type="button" onClick={() => abort.current?.abort()} style={chip} className="flex h-9 flex-1 items-center justify-center gap-2 rounded-[4px] font-mono text-xs font-bold">
            <IconLoader2 size={16} className="animate-spin" /> Cancelar
          </button>
        ) : (
          <button type="button" onClick={run} disabled={!pending} style={primary} className="flex h-9 flex-1 items-center justify-center gap-2 rounded-[4px] font-mono text-xs font-bold disabled:opacity-40">
            Procesar {pending || ""}
          </button>
        )}
        <button type="button" onClick={zip} disabled={!done.length || running} style={chip} className="flex h-9 items-center justify-center gap-1.5 rounded-[4px] px-3 font-mono text-xs font-bold disabled:opacity-40">
          <IconFileZip size={16} /> ZIP {done.length ? `(${done.length})` : ""}
        </button>
      </div>
      {done.length > 0 && (
        <p className="font-mono text-[10px] opacity-60">
          {fmt(before)} → {fmt(after)}
          {before > 0 && ` (${after <= before ? "−" : "+"}${Math.abs(Math.round((1 - after / before) * 100))}%)`}
        </p>
      )}
    </div>
  );

  const picker = (
    <>
      <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        style={{ borderColor: drag ? textTheme : `${textTheme}50` }}
        className={`ft-drop flex w-full shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border-2 border-dashed bg-black/30 text-center ${items.length ? "py-2" : "py-8"}`}
      >
        <IconPhotoPlus size={20} className="opacity-70" />
        <span className="text-sm font-semibold">{items.length ? "Añadir más imágenes" : "Suelta o elige varias imágenes"}</span>
        {!items.length && hint && <span className="font-mono text-[10px] opacity-50">{hint}</span>}
      </button>
    </>
  );

  if (!expanded) {
    return (
      <div style={{ "--theme": textTheme, color: textTheme }} className={`flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 ${styles.scrollContainer}`}>
        {picker}
        {list}
        {items.length > 0 && controls}
      </div>
    );
  }

  return (
    <div style={{ "--theme": textTheme, color: textTheme }} className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] gap-3 p-3">
      <div className="flex min-h-0 flex-col gap-2">
        {current ? (
          <ZoomView
            width={dims?.[0] || 1}
            height={dims?.[1] || 1}
            textTheme={textTheme}
            className="flex-1"
            overlay={
              current.out && (
                <div className="absolute left-2 top-2 flex rounded-[3px] bg-black/80 p-0.5 font-mono text-[11px]">
                  {[
                    [false, "Resultado"],
                    [true, "Original"],
                  ].map(([v, l]) => (
                    <button key={l} type="button" onClick={() => setShowOriginal(v)} style={showOriginal === v ? primary : { color: textTheme }} className="rounded-[2px] px-2 py-0.5 font-bold">
                      {l}
                    </button>
                  ))}
                </div>
              )
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {dims && <img src={shownUrl} alt={current.file.name} draggable={false} width={dims[0]} height={dims[1]} style={checker ? CHECKER : undefined} className="block select-none" />}
          </ZoomView>
        ) : (
          <div className="flex flex-1 items-center justify-center rounded-[4px] bg-black/30 font-mono text-xs opacity-50">Añade imágenes para verlas aquí con zoom</div>
        )}
        {current && (
          <div className="shrink-0 text-center font-mono text-[11px] opacity-60">
            {current.file.name}
            {dims ? ` · ${dims[0]}×${dims[1]} px` : ""} · rueda: zoom · arrastrar: mover · doble clic: 100%
          </div>
        )}
      </div>
      <div className={`flex min-h-0 flex-col gap-2 overflow-y-auto pr-1 ${styles.scrollContainer}`}>
        {picker}
        {list}
        {items.length > 0 && controls}
      </div>
    </div>
  );
}
