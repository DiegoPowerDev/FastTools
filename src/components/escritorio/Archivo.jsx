"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { useRef, useState } from "react";
import { Btn, cx } from "./ui";
/** Zona donde soltar un archivo. Nada se sube: se lee en este equipo */
export function Soltar({ onFile, children, className }) {
    const [encima, setEncima] = useState(false);
    return (<div onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files"))
                return;
            e.preventDefault();
            setEncima(true);
        }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setEncima(false)} onDrop={(e) => {
            const f = e.dataTransfer.files[0];
            setEncima(false);
            if (!f)
                return;
            e.preventDefault();
            onFile(f);
        }} className={cx("ft-suelta", encima && "is-over", className)}>
      {children}
    </div>);
}
export function BotonArchivo({ onFile, accept, children, variant, size = "sm" }) {
    const ref = useRef(null);
    return (<>
      <Btn size={size} variant={variant} onClick={() => ref.current?.click()}>
        {children}
      </Btn>
      <input ref={ref} type="file" accept={accept} hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f)
                onFile(f);
        }}/>
    </>);
}
/** Lista desplegable del sistema, con el estilo de los campos */
export function Elegir({ label, value, onChange, options, className }) {
    return (<select aria-label={label} title={label} value={value} onChange={(e) => onChange(e.target.value)} className={cx("ft-input ft-elegir h-8 min-w-0 px-2 text-xs", className)}>
      {options.map((o) => (<option key={o.value} value={o.value}>
          {o.label}
        </option>))}
    </select>);
}
export const copiar = async (texto, aviso) => {
    const { toast } = await import("./puente");
    try {
        await navigator.clipboard.writeText(texto);
        toast(aviso);
    }
    catch {
        toast("No se pudo copiar", "danger");
    }
};
