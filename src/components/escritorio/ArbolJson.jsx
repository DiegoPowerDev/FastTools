"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { ChevronRight } from "lucide-react";
import { memo, useState } from "react";
import { comoTexto, rutaLegible } from "./datos";
import { cx } from "./ui";
const TRAMO = 100; // hijos que se pintan de una vez
const hijos = (n) => (n.t === "obj" ? n.v : n.t === "arr" ? n.v.map((v, i) => [i, v]) : []);
const resumen = (n) => (n.t === "arr" ? `[${n.v.length}]` : n.t === "obj" ? `{${n.v.length}}` : "");
export function Valor({ nodo, largo = 160 }) {
    if (nodo.t === "obj" || nodo.t === "arr")
        return <span className="text-ft-muted">{resumen(nodo)}</span>;
    const s = nodo.t === "txt" ? `"${nodo.v}"` : nodo.t === "nul" ? "null" : comoTexto(nodo);
    return <span className={nodo.t === "txt" ? "text-ft-ink" : nodo.t === "nul" ? "text-ft-muted" : "text-ft-accent2"}>{s.length > largo ? `${s.slice(0, largo)}…` : s}</span>;
}
const Rama = memo(function Rama({ clave, nodo, ruta, nivel, elegida, onElegir }) {
    const h = hijos(nodo);
    const [abierta, setAbierta] = useState(nivel < 2 || (nivel < 4 && h.length <= 12));
    const [tope, setTope] = useState(TRAMO);
    const id = rutaLegible(ruta);
    return (<li>
      <div className={cx("ft-rama", elegida === id && "is-on")} style={{ paddingLeft: nivel * 14 }}>
        {h.length ? (<button type="button" onClick={() => setAbierta(!abierta)} aria-expanded={abierta} aria-label={`${abierta ? "Plegar" : "Desplegar"} ${id}`} className="grid h-5 w-5 shrink-0 place-items-center text-ft-muted">
            <ChevronRight size={13} className={cx("transition-transform", abierta && "rotate-90")}/>
          </button>) : (<span className="w-5 shrink-0"/>)}
        <button type="button" onClick={() => onElegir(ruta, nodo)} title="Copiar la ruta" className="min-w-0 flex-1 truncate text-left">
          <span className="text-ft-accent">{clave ?? "todo"}</span>
          <span className="text-ft-muted">: </span>
          <Valor nodo={nodo}/>
        </button>
      </div>
      {abierta && h.length > 0 && (<ul>
          {h.slice(0, tope).map(([k, v], i) => (<Rama key={`${i}-${k}`} clave={k} nodo={v} ruta={[...ruta, k]} nivel={nivel + 1} elegida={elegida} onElegir={onElegir}/>))}
          {h.length > tope && (<li style={{ paddingLeft: (nivel + 1) * 14 + 20 }}>
              <button type="button" onClick={() => setTope(tope + TRAMO)} className="py-1 text-ft-accent underline">
                Mostrar más ({h.length - tope})
              </button>
            </li>)}
        </ul>)}
    </li>);
});
/** Campos cuyo nombre o valor contienen la búsqueda (como mucho 200) */
function buscar(n, q, ruta = [], sale = []) {
    for (const [k, v] of hijos(n)) {
        if (sale.length >= 200)
            break;
        const suelto = v.t !== "obj" && v.t !== "arr";
        if (String(k).toLowerCase().includes(q) || (suelto && comoTexto(v).toLowerCase().includes(q)))
            sale.push([[...ruta, k], v]);
        buscar(v, q, [...ruta, k], sale);
    }
    return sale;
}
export default function ArbolJson({ nodo, busqueda, elegida, onElegir }) {
    const q = busqueda.trim().toLowerCase();
    if (q) {
        const r = buscar(nodo, q);
        if (!r.length)
            return <p className="p-3 text-sm text-ft-muted">Ningún campo coincide.</p>;
        return (<ul className="font-mono text-xs">
        {r.map(([ruta, v]) => {
                const id = rutaLegible(ruta);
                return (<li key={id} className={cx("ft-rama px-2", elegida === id && "is-on")}>
              <button type="button" onClick={() => onElegir(ruta, v)} title="Copiar la ruta" className="min-w-0 flex-1 truncate text-left">
                <span className="text-ft-accent">{id}</span>
                <span className="text-ft-muted">: </span>
                <Valor nodo={v}/>
              </button>
            </li>);
            })}
      </ul>);
    }
    return (<ul className="font-mono text-xs">
      <Rama clave={null} nodo={nodo} ruta={[]} nivel={0} elegida={elegida} onElegir={onElegir}/>
    </ul>);
}
