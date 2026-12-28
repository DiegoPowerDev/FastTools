"use client";
import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { IconDownload, IconUpload } from "@tabler/icons-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { backupFileName, buildBackup, downloadJson, parseBackup } from "@/lib/backup";

// Exportar / importar datos como JSON.
// store: el store vanilla (pageStore o fireStore); mode: "guest" | "user"
export default function DataBackup({ store, mode }) {
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null); // { data, summary, fileName }
  const [busy, setBusy] = useState(false);

  const exportData = () => {
    downloadJson(buildBackup(store.getState(), mode), backupFileName());
    toast.success("Copia de seguridad descargada");
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite elegir el mismo archivo otra vez
    if (!file) return;
    try {
      const text = await file.text();
      const { data, summary } = parseBackup(text, { mode, current: store.getState() });
      setPending({ data, summary, fileName: file.name });
    } catch (err) {
      toast.error(err.message || "No se pudo leer la copia de seguridad");
    }
  };

  const confirmImport = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await store.getState().importData(pending.data);
      toast.success("Copia de seguridad importada");
    } catch (err) {
      console.error(err);
      toast.error("Falló la importación: tus datos no se modificaron");
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <section className="w-full" aria-label="Copia de seguridad">
      <div className="ft-section-label">Tus datos</div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={exportData} className="ft-tile !flex-row !gap-2 py-2.5 text-sm font-semibold">
          <IconDownload size={18} /> Exportar JSON
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="ft-tile !flex-row !gap-2 py-2.5 text-sm font-semibold">
          <IconUpload size={18} /> Importar JSON
        </button>
      </div>
      <p className="mt-2 font-mono text-[11px] text-ft-ink/45">
        Notas, enlaces, colores, tema y distribución{mode === "user" ? " y tareas" : ""}. Los archivos no salen de tu dispositivo.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={onFile}
      />

      <AlertDialog open={!!pending} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <AlertDialogContent className="bg-black text-ft-ink border-[color:var(--ft-text)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[color:var(--ft-text)]">¿Importar copia de seguridad?</AlertDialogTitle>
            <AlertDialogDescription className="text-ft-ink/70">
              <span className="font-mono text-xs">{pending?.fileName}</span>
              <br />
              Esto <strong className="text-ft-ink">reemplazará</strong> lo que tienes ahora:{" "}
              {pending?.summary.join(", ")}. Exporta una copia antes si quieres conservarlo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy} className="bg-transparent text-ft-ink border-white/30 hover:bg-white/10 hover:text-ft-ink">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                confirmImport();
              }}
              style={{ backgroundColor: "var(--ft-text)", color: "var(--ft-theme)" }}
            >
              {busy ? "Importando…" : "Reemplazar mis datos"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
