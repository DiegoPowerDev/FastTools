"use client";
// Generación de QR en lote: una línea por código (o "nombre, contenido"),
// mismos colores y tamaño que el generador, y descarga en ZIP.
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import toast from "react-hot-toast";
import { IconFileZip, IconLoader2 } from "@tabler/icons-react";

const MAX = 500;

// "nombre, contenido" (o tabulador) → { name, value }; si no, solo contenido
function parse(text, named) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX)
    .map((line, i) => {
      if (named) {
        const m = line.match(/^([^,\t;]+)[,\t;]\s*(.+)$/);
        if (m) return { name: m[1].trim(), value: m[2].trim() };
      }
      return { name: null, value: line, i };
    });
}

const safeName = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^[a-z]+:\/\//i, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "qr";

export default function QrBatch({ theme, textTheme, fgColor, bgColor, size, expanded }) {
  const [text, setText] = useState("https://ejemplo.com/producto/1\nhttps://ejemplo.com/producto/2\nhttps://ejemplo.com/producto/3");
  const [named, setNamed] = useState(false);
  const [format, setFormat] = useState("png");
  const [busy, setBusy] = useState(false);
  const [previews, setPreviews] = useState([]);
  const items = useMemo(() => parse(text, named), [text, named]);

  // Miniaturas de los primeros códigos
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const out = [];
      for (const it of items.slice(0, expanded ? 24 : 6)) {
        try {
          out.push({ ...it, url: await QRCode.toDataURL(it.value, { width: 160, margin: 1, errorCorrectionLevel: "M", color: { dark: fgColor, light: bgColor } }) });
        } catch {
          out.push({ ...it, error: true });
        }
      }
      if (alive) setPreviews(out);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [items, fgColor, bgColor, expanded]);

  const run = async () => {
    if (!items.length) return;
    setBusy(true);
    try {
      const { zipSync, strToU8 } = await import("fflate");
      const entries = {};
      const pad = String(items.length).length;
      let failed = 0;
      const rows = ["archivo,contenido"];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const stem = `${String(i + 1).padStart(pad, "0")}_${safeName(it.name || it.value)}`;
        const opts = { margin: 2, errorCorrectionLevel: "M", color: { dark: fgColor, light: bgColor } };
        try {
          rows.push(`${stem}.${format},"${it.value.replace(/"/g, '""')}"`);
          if (format === "svg") entries[`${stem}.svg`] = [strToU8(await QRCode.toString(it.value, { ...opts, type: "svg", width: size })), { level: 6 }];
          else {
            const url = await QRCode.toDataURL(it.value, { ...opts, width: size });
            const bin = atob(url.split(",")[1]);
            const bytes = new Uint8Array(bin.length);
            for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
            entries[`${stem}.png`] = [bytes, { level: 0 }];
          }
        } catch {
          rows.pop();
          failed++;
        }
      }
      // Índice para saber qué contiene cada archivo
      entries["indice.csv"] = [strToU8(rows.join("\n")), { level: 6 }];
      const zip = zipSync(entries);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
      a.download = `codigos_qr.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast.success(`${items.length - failed} códigos en el ZIP${failed ? ` · ${failed} demasiado largos` : ""}`);
    } finally {
      setBusy(false);
    }
  };

  const chip = (on) => (on ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` });
  return (
    <div className={`grid min-h-0 flex-1 gap-3 p-2 ${expanded ? "grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" : "grid-cols-1 overflow-y-auto"}`} style={{ color: textTheme }}>
      <div className="flex min-h-0 flex-col gap-2 font-mono text-[11px]">
        <label htmlFor="qr-batch" className="opacity-70">
          {named ? "Una línea por código: nombre, contenido" : "Una línea por código (URL o texto)"} · máx. {MAX}
        </label>
        <textarea
          id="qr-batch"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          style={{ color: "var(--ft-ink)", outline: `1px solid ${textTheme}50`, backgroundColor: "rgba(0,0,0,.4)" }}
          className={`w-full resize-none rounded-[4px] p-2 text-xs leading-relaxed ${expanded ? "min-h-0 flex-1" : "h-36"}`}
          placeholder={named ? "Mesa 1, https://menu.com/m1" : "https://…"}
        />
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => setNamed((v) => !v)} aria-pressed={named} style={chip(named)} className="rounded-[3px] px-2 py-1">
            Con nombre de archivo
          </button>
          {["png", "svg"].map((f) => (
            <button key={f} type="button" onClick={() => setFormat(f)} style={chip(format === f)} className="rounded-[3px] px-2 py-1 font-bold uppercase">
              {f}
            </button>
          ))}
          <span className="opacity-50">
            {size} px · colores del generador
          </span>
        </div>
        <button type="button" onClick={run} disabled={busy || !items.length} style={chip(true)} className="flex h-9 items-center justify-center gap-2 rounded-[4px] text-xs font-bold disabled:opacity-40">
          {busy ? <IconLoader2 size={16} className="animate-spin" /> : <IconFileZip size={16} />} Descargar {items.length} en ZIP
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
          {previews.map((p, i) => (
            <figure key={i} className="flex flex-col gap-1 rounded-[4px] bg-black/40 p-1.5">
              {p.error ? (
                <div className="flex aspect-square items-center justify-center text-center font-mono text-[10px] text-ft-danger">Demasiado largo</div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt={`QR ${i + 1}`} className="aspect-square w-full rounded-[2px]" />
              )}
              <figcaption className="truncate font-mono text-[10px] opacity-70" title={p.value}>
                {p.name || p.value}
              </figcaption>
            </figure>
          ))}
        </div>
        {items.length > previews.length && <p className="mt-2 font-mono text-[10px] opacity-50">… y {items.length - previews.length} más</p>}
      </div>
    </div>
  );
}
