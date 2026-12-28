import { authFetch } from "@/lib/authFetch";
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import styles from "@/components/style.module.css";
import { TimePicker } from "../ui/timePicker";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { getAuth } from "firebase/auth";
import toast from "react-hot-toast";
import { useFireStore } from "@/store/fireStore";
import { cn } from "@/lib/utils";
import { IconLoader2, IconPhotoPlus, IconX } from "@tabler/icons-react";
import { DAYS, FREQ, endFor, fmtDate, relative } from "./taskUtils";

const FREQS = ["daily", "weekly", "monthly", "special"];

// Atajos para tareas especiales (fecha fija)
const PRESETS = [
  { label: "En 1 h", make: () => new Date(Date.now() + 36e5) },
  { label: "Hoy 23:59", make: () => { const d = new Date(); d.setHours(23, 59, 0, 0); return d; } },
  { label: "Mañana", make: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(23, 59, 0, 0); return d; } },
  { label: "En 1 semana", make: () => { const d = new Date(); d.setDate(d.getDate() + 7); d.setHours(23, 59, 0, 0); return d; } },
];


export default function CreateTask({ open, setOpen, initialName = "", initialFrequency = "special" }) {
  const { newTask, lastTaskId, theme, textTheme } = useFireStore();
  const [name, setName] = useState("");
  const [descrition, setDescrition] = useState("");
  const [frequency, setFrequency] = useState(initialFrequency);
  const [weekday, setWeekday] = useState(String(new Date().getDay()));
  const [customEnd, setCustomEnd] = useState(null);
  const [pickerKey, setPickerKey] = useState(0);
  const [pickerInitial, setPickerInitial] = useState(null);
  const [image, setImage] = useState(null); // { file, url }
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef(null);
  const nameRef = useRef(null);

  const uid = getAuth().currentUser?.uid;
  const end = endFor(frequency, { weekday, custom: customEnd });
  const endOk = end && end > new Date();

  // Al abrir: datos que vienen del campo rápido y formulario limpio
  useEffect(() => {
    if (open) {
      setFrequency(FREQS.includes(initialFrequency) ? initialFrequency : "special");
      setName(initialName);
      setTimeout(() => nameRef.current?.focus(), 50);
    } else {
      setName("");
      setDescrition("");
      setCustomEnd(null);
      setPickerInitial(null);
      setImage((img) => {
        if (img) URL.revokeObjectURL(img.url);
        return null;
      });
    }
  }, [open, initialName, initialFrequency]);

  const takeImage = (file) => {
    if (!file || !file.type.startsWith("image/")) return toast.error("Selecciona un archivo de imagen válido");
    setImage((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return { file, url: URL.createObjectURL(file) };
    });
  };

  useEffect(() => {
    if (!open) return;
    const onPaste = (e) => {
      if (!containerRef.current?.contains(e.target) && e.target !== document.body) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) {
        e.preventDefault();
        takeImage(item.getAsFile());
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open]);

  const applyPreset = (p) => {
    const d = p.make();
    setPickerInitial(d);
    setCustomEnd(d);
    setPickerKey((k) => k + 1);
  };

  async function uploadTaskImage(taskId, file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("taskId", taskId);
    const res = await authFetch(`/api/task/${uid}/${taskId}`, { method: "POST", body: formData });
    if (!res.ok) throw new Error("Falló la subida");
    return res.json();
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) return toast.error("Ponle un nombre a la tarea");
    if (!endOk) return toast.error("La fecha de fin debe ser posterior a la hora actual");
    setBusy(true);
    const nextId = lastTaskId + 1;
    let imageUrl = "";
    if (image) {
      try {
        imageUrl = (await uploadTaskImage(nextId, image.file)).secure_url ?? "";
      } catch (err) {
        console.error(err);
        toast.error("No se pudo subir la imagen; la tarea se crea sin ella");
      }
    }
    newTask({
      id: nextId,
      name: name.trim(),
      descrition,
      startDate: new Date(),
      endDate: end,
      frequency,
      state: "active",
      notes: [],
      image: imageUrl,
    });
    setBusy(false);
    setOpen(false);
    toast.success(frequency === "special" ? "Tarea creada" : "Rutina creada");
  };

  const field = { color: textTheme, border: `1px solid ${textTheme}60`, backgroundColor: "#00000066" };
  const chip = (active) => ({
    color: active ? theme : textTheme,
    backgroundColor: active ? textTheme : "transparent",
    border: `1px solid ${active ? textTheme : `${textTheme}50`}`,
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
      <DialogContent
        ref={containerRef}
        style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}
        className={cn(styles.scrollContainer, "max-w-2xl max-h-[92dvh] overflow-y-auto flex flex-col gap-4")}
      >
        <DialogHeader>
          <DialogTitle className="ft-title text-center uppercase">Nueva tarea</DialogTitle>
          <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}90` }}>
            Pega una imagen con ⌘/Ctrl + V en cualquier momento
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {/* Imagen */}
          <label
            htmlFor="task-image"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              takeImage(e.dataTransfer.files?.[0]);
            }}
            style={{ border: `1px ${image ? "solid" : "dashed"} ${dragging ? textTheme : `${textTheme}70`}` }}
            className={cn(
              "group relative flex min-h-28 cursor-pointer items-center justify-center overflow-hidden rounded-[6px] transition-transform duration-200",
              dragging && "scale-[1.01]"
            )}
          >
            {image ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="max-h-48 max-w-full object-contain" src={image.url} alt="Imagen de la tarea" />
                <button
                  type="button"
                  aria-label="Quitar imagen"
                  onClick={(e) => {
                    e.preventDefault();
                    URL.revokeObjectURL(image.url);
                    setImage(null);
                  }}
                  className="absolute right-2 top-2 rounded-full bg-black/80 p-1 opacity-70 transition-opacity hover:opacity-100"
                >
                  <IconX size={16} />
                </button>
              </>
            ) : (
              <span className="flex flex-col items-center gap-1 font-mono text-xs opacity-60 transition-opacity group-hover:opacity-100">
                <IconPhotoPlus size={26} />
                {dragging ? "¡Suéltala!" : "Imagen opcional · clic, arrastra o pega"}
              </span>
            )}
          </label>
          <input type="file" accept="image/*" className="hidden" id="task-image" onChange={(e) => takeImage(e.target.files?.[0])} />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm font-bold">
                Nombre
                <Input ref={nameRef} style={field} placeholder="¿Qué hay que hacer?" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-bold">
                Descripción
                <Textarea
                  placeholder="Detalles, enlaces, pasos… (opcional)"
                  rows={5}
                  style={{ ...field, "--theme": textTheme, color: "var(--ft-ink)" }}
                  className={cn(styles.scrollContainer, "resize-none font-normal")}
                  value={descrition}
                  onChange={(e) => setDescrition(e.target.value)}
                />
              </label>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-sm font-bold">Frecuencia</span>
                <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Frecuencia">
                  {FREQS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={frequency === f}
                      onClick={() => setFrequency(f)}
                      style={chip(frequency === f)}
                      className="rounded-[4px] px-1 py-2 text-xs font-bold transition-transform duration-150 active:scale-95"
                    >
                      {f === "special" ? "Una vez" : FREQ[f].label}
                    </button>
                  ))}
                </div>
              </div>

              {frequency === "daily" && <p className="font-mono text-xs opacity-70">Vence hoy a las 23:59 y se renueva cada día.</p>}
              {frequency === "monthly" && <p className="font-mono text-xs opacity-70">Vence el último día del mes y se renueva cada mes.</p>}
              {frequency === "weekly" && (
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-xs opacity-70">Vence cada:</span>
                  <div className="grid grid-cols-7 gap-1">
                    {DAYS.map((d, i) => (
                      <button
                        key={d}
                        type="button"
                        title={d}
                        aria-pressed={weekday === String(i)}
                        onClick={() => setWeekday(String(i))}
                        style={chip(weekday === String(i))}
                        className="rounded-[4px] py-1.5 text-[11px] font-bold transition-transform duration-150 active:scale-95"
                      >
                        {d.slice(0, 2)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {frequency === "special" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-1">
                    {PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyPreset(p)}
                        style={chip(false)}
                        className="rounded-[4px] px-2 py-1 font-mono text-[11px] transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <TimePicker key={pickerKey} initial={pickerInitial} setNewDate={setCustomEnd} />
                </div>
              )}

              <div
                className="mt-auto rounded-[4px] px-3 py-2 font-mono text-xs"
                style={{ border: `1px solid ${endOk ? `${textTheme}40` : "#f87171"}`, color: endOk ? textTheme : "#f87171" }}
              >
                {end ? (
                  <>
                    Vence {relative(end)} · <span className="opacity-70">{fmtDate(end)}</span>
                  </>
                ) : (
                  "Elige una fecha de fin"
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            style={{ color: theme, backgroundColor: textTheme }}
            className="ft-grad ft-tool mx-auto flex h-12 w-full items-center justify-center gap-2 font-bold uppercase tracking-wider transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 md:w-2/3"
          >
            {busy && <IconLoader2 size={18} className="animate-spin" />}
            {busy ? "Creando…" : "Crear tarea"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
