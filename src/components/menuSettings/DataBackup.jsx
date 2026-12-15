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
    toast.success("Backup downloaded");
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
      toast.error(err.message || "Could not read the backup");
    }
  };

  const confirmImport = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await store.getState().importData(pending.data);
      toast.success("Backup imported");
    } catch (err) {
      console.error(err);
      toast.error("Import failed — your data was not changed");
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <section className="w-full" aria-label="Backup">
      <div className="ft-section-label">Your data</div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={exportData} className="ft-tile !flex-row !gap-2 py-2.5 text-sm font-semibold">
          <IconDownload size={18} /> Export JSON
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="ft-tile !flex-row !gap-2 py-2.5 text-sm font-semibold">
          <IconUpload size={18} /> Import JSON
        </button>
      </div>
      <p className="mt-2 font-mono text-[11px] text-white/45">
        Notes, links, colors, theme, layout{mode === "user" ? " and tasks" : ""}. Files stay on your device.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={onFile}
      />

      <AlertDialog open={!!pending} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <AlertDialogContent className="bg-black text-white border-[color:var(--ft-text)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[color:var(--ft-text)]">Import backup?</AlertDialogTitle>
            <AlertDialogDescription className="text-white/70">
              <span className="font-mono text-xs">{pending?.fileName}</span>
              <br />
              This will <strong className="text-white">replace</strong> your current:{" "}
              {pending?.summary.join(", ")}. Export a backup first if you want to keep them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy} className="bg-transparent text-white border-white/30 hover:bg-white/10 hover:text-white">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                confirmImport();
              }}
              style={{ backgroundColor: "var(--ft-text)", color: "var(--ft-theme)" }}
            >
              {busy ? "Importing…" : "Replace my data"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
