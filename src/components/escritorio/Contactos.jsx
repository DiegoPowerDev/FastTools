"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { ClipboardPaste, FolderOpen, Info, RotateCcw, Save, SlidersHorizontal } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { BotonArchivo, Elegir, Soltar } from "./Archivo";
import { Btn, cx, Segmented } from "./ui";
import { CAMPOS, CRMS, detectarCampos, exportar, limpiar, OPCIONES, PAISES } from "./contactos";
import { decodificar, escribirCsv, leerCsv } from "./datos";
import { useLocal } from "./puente";
import { saveFile } from "./puente";
import { useLista } from "./estado";
import { toast } from "./puente";
import { confirmar } from "./puente";
const ACEPTA = ".csv,.tsv,.txt,.xlsx";
const TRAMO = 100;
const UNIR = [
    { value: "correo", label: "Repetidos: mismo correo" },
    { value: "telefono", label: "Repetidos: mismo teléfono" },
    { value: "cualquiera", label: "Repetidos: correo o teléfono" },
    { value: "no", label: "No quitar repetidos" },
];
const dejar = (lista) => useLista.setState({ lista });
function empezar(nombre, hojas, hoja = 0) {
    const { tabla } = hojas[hoja];
    if (!tabla.filas.length)
        throw new Error("No hay filas: la primera debe tener los nombres de las columnas");
    dejar({ nombre, hojas, hoja, tabla, campos: detectarCampos(tabla) });
}
async function abrir(f) {
    try {
        const b = new Uint8Array(await f.arrayBuffer());
        const excel = /\.xlsx?$/i.test(f.name) || (b[0] === 0x50 && b[1] === 0x4b);
        const hojas = excel ? (await import("./excel")).leerExcel(b) : [{ nombre: "", tabla: leerCsv(decodificar(b)) }];
        empezar(f.name.replace(/\.[^.]+$/, ""), hojas, Math.max(0, hojas.findIndex((h) => h.tabla.filas.length)));
    }
    catch (e) {
        toast(e instanceof Error ? e.message : String(e), "danger");
    }
}
async function pegar() {
    try {
        const t = await navigator.clipboard.readText();
        empezar("contactos", [{ nombre: "", tabla: leerCsv(t) }]);
    }
    catch (e) {
        toast(e instanceof Error && e.message.startsWith("No hay") ? e.message : "No se pudo leer el portapapeles", "danger");
    }
}
export default function Contactos({ expanded = false }) {
    const lista = useLista((s) => s.lista);
    if (lista)
        return <Limpieza lista={lista} expanded={expanded}/>;
    return (<Soltar onFile={abrir} className="ft-hueco flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="max-w-md text-base text-ft-ink">Suelta una lista de contactos en CSV o Excel</p>
      <p className="max-w-md text-sm leading-relaxed text-ft-muted">Quita los repetidos, revisa los correos, pasa los teléfonos a formato internacional y pone las columnas como las espera tu CRM.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <BotonArchivo onFile={abrir} accept={ACEPTA} variant="solid" size="md">
          <FolderOpen size={14}/> Abrir archivo
        </BotonArchivo>
        <Btn onClick={pegar}>
          <ClipboardPaste size={14}/> Pegar de Excel
        </Btn>
      </div>
      <p className="text-xs text-ft-muted">La lista no sale de este equipo ni se guarda al cerrar la página. El archivo original no se modifica.</p>
    </Soltar>);
}
function Limpieza({ lista, expanded }) {
    const [crm, setCrm] = useLocal("ft-contactos-crm", "hubspot");
    const [op, setOp] = useLocal("ft-contactos-opciones", OPCIONES);
    const [vista, setVista] = useState("lista");
    const [verColumnas, setVerColumnas] = useState(true);
    const [tope, setTope] = useState(TRAMO);
    const d = useDeferredValue(useMemo(() => ({ lista, crm, op }), [lista, crm, op]));
    const r = useMemo(() => limpiar(d.lista.tabla, d.lista.campos, d.crm, d.op), [d]);
    const filas = useMemo(() => r.filas.filter((f) => f.estado === vista), [r, vista]);
    useEffect(() => setTope(TRAMO), [vista, lista.nombre, lista.hoja]);
    const ponerCampo = (i, c) => dejar({ ...lista, campos: lista.campos.map((x, k) => (k === i ? c : x)) });
    const editar = (i, origen, v) => {
        const tabla = { ...lista.tabla, filas: lista.tabla.filas.map((f, k) => (k === i ? f.map((x, j) => (j === origen ? v : x)) : f)) };
        dejar({ ...lista, tabla });
    };
    const guardar = (estado) => {
        const sufijo = estado === "lista" ? CRMS[crm].nombre.replace(/\W.*$/, "").toLowerCase() : estado === "revisar" ? "por-revisar" : "repetidos";
        const csv = escribirCsv(exportar(limpiar(lista.tabla, lista.campos, crm, op), estado));
        // La marca inicial solo donde se abre con Excel: algunos importadores la leen como parte del primer nombre
        saveFile(`${lista.nombre}-${sufijo}.csv`, (crm === "generico" || estado !== "lista" ? "\ufeff" : "") + csv, "csv", "CSV");
    };
    const otra = async () => {
        if (lista.tabla !== lista.hojas[lista.hoja].tabla && !(await confirmar("¿Quitar esta lista? Se pierden las correcciones que hiciste a mano.")))
            return;
        dejar(null);
    };
    const sinContacto = !lista.campos.some((c) => c === "correo" || c === "telefono" || c === "movil");
    return (<Soltar onFile={abrir} className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 max-w-[16rem] truncate text-sm font-semibold text-ft-ink" title={lista.nombre}>
          {lista.nombre}
        </span>
        <span className="font-mono text-xs text-ft-muted">{lista.tabla.filas.length} filas</span>
        {lista.hojas.length > 1 && (<Elegir label="Hoja del Excel" value={String(lista.hoja)} onChange={(v) => {
                try {
                    empezar(lista.nombre, lista.hojas, Number(v));
                }
                catch {
                    toast("Esa hoja está vacía", "warn");
                }
            }} options={lista.hojas.map((h, i) => ({ value: String(i), label: h.nombre }))}/>)}
        <span className="ml-auto flex gap-2">
          <Btn size="sm" aria-expanded={verColumnas} onClick={() => setVerColumnas(!verColumnas)}>
            <SlidersHorizontal size={13}/> Columnas
          </Btn>
          <Btn size="sm" onClick={otra}>
            <RotateCcw size={13}/> Otra lista
          </Btn>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Elegir label="CRM de destino" value={crm} onChange={setCrm} options={Object.entries(CRMS).map(([value, c]) => ({ value: value, label: `Para ${c.nombre}` }))}/>
        <Elegir label="País de los teléfonos sin código" value={op.pais} onChange={(pais) => setOp({ ...op, pais })} options={PAISES}/>
        <Elegir label="Qué cuenta como repetido" value={op.unir} onChange={(unir) => setOp({ ...op, unir })} options={UNIR}/>
        <button type="button" className="ft-chip" aria-pressed={op.nombres} onClick={() => setOp({ ...op, nombres: !op.nombres })} title="«ANA PÉREZ» pasa a «Ana Pérez»">
          Arreglar mayúsculas
        </button>
        {op.unir !== "no" && (<button type="button" className="ft-chip" aria-pressed={op.completar} onClick={() => setOp({ ...op, completar: !op.completar })} title="Los datos que falten se toman de la fila repetida">
            Aprovechar los repetidos
          </button>)}
      </div>
      {verColumnas && (<div className={cx("ft-caja grid shrink-0 grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-x-4 gap-y-1.5 overflow-auto p-2.5", expanded ? "max-h-56" : "max-h-36")}>
          {lista.tabla.columnas.map((c, i) => (<div key={c} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate text-ft-ink" title={c}>
                {c}
              </span>
              <Elegir label={`Qué es la columna ${c}`} className="!h-7 w-36" value={lista.campos[i]} onChange={(v) => ponerCampo(i, v)} options={CAMPOS}/>
            </div>))}
        </div>)}
      {sinContacto && <p className="ft-alert tone-warn text-xs">Indica en «Columnas» cuál es el correo o el teléfono.</p>}
      <Segmented label="Filas" size="sm" value={vista} onChange={setVista} options={[
            { value: "lista", label: `Listos ${r.listas}` },
            { value: "revisar", label: `Por revisar ${r.revisar}` },
            { value: "duplicada", label: `Repetidos ${r.duplicadas}` },
        ]}/>
      <div className="ft-caja min-h-0 flex-1 overflow-auto">
        {filas.length ? (<>
            <table className="ft-tabla">
              <thead>
                <tr>
                  <th>Fila</th>
                  {vista !== "lista" && <th>Motivo</th>}
                  {r.columnas.map((c) => (<th key={c.nombre}>{c.nombre}</th>))}
                </tr>
              </thead>
              <tbody>
                {filas.slice(0, tope).map((f) => (<tr key={f.i}>
                    <td className="text-ft-muted">{f.i + 2}</td>
                    {vista !== "lista" && <td className="text-ft-warn">{f.motivo}</td>}
                    {f.celdas.map((c, k) => {
                    const { origen, nombre } = r.columnas[k];
                    return <Casilla key={k} valor={c.valor} original={lista.tabla.filas[f.i]?.[origen] ?? ""} nota={c.error ?? c.aviso} tono={c.error ? "danger" : c.aviso ? "aviso" : ""} nombre={`${nombre}, fila ${f.i + 2}`} onEditar={(v) => editar(f.i, origen, v)}/>;
                })}
                  </tr>))}
              </tbody>
            </table>
            {filas.length > tope && (<button type="button" onClick={() => setTope(tope + TRAMO)} className="w-full p-2 text-xs text-ft-accent underline">
                Mostrar más ({filas.length - tope})
              </button>)}
          </>) : (<p className="p-3 text-sm text-ft-muted">{vista === "lista" ? "Ninguna fila está lista todavía." : vista === "revisar" ? "Nada por revisar." : "No hay repetidos."}</p>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-ft-muted">
          <Info size={12} className="shrink-0"/>
          {r.avisos ? `${r.avisos === 1 ? "1 fila corregida o completada" : `${r.avisos} filas corregidas o completadas`} (subrayado). ` : ""}Doble clic en una casilla para corregirla.
        </span>
        {vista !== "lista" && (<Btn size="sm" disabled={!filas.length} onClick={() => guardar(vista)}>
            <Save size={13}/> Guardar {vista === "revisar" ? "por revisar" : "repetidos"}
          </Btn>)}
        <Btn size="sm" variant="solid" disabled={!r.listas} onClick={() => guardar("lista")}>
          <Save size={13}/> Guardar {r.listas} listos
        </Btn>
      </div>
    </Soltar>);
}
function Casilla({ valor, original, nota, tono, nombre, onEditar }) {
    const [edita, setEdita] = useState(false);
    if (edita) {
        const fin = (v) => {
            setEdita(false);
            if (v !== original)
                onEditar(v);
        };
        return (<td className="!p-0.5">
        <input autoFocus aria-label={nombre} defaultValue={original} className="ft-input h-6 w-full min-w-40 px-1.5 text-xs" onBlur={(e) => fin(e.target.value)} onKeyDown={(e) => {
                if (e.key === "Enter")
                    fin(e.currentTarget.value);
                if (e.key === "Escape")
                    setEdita(false);
            }}/>
      </td>);
    }
    return (<td tabIndex={0} onDoubleClick={() => setEdita(true)} onKeyDown={(e) => e.key === "Enter" && setEdita(true)} title={[nota, valor !== original && original ? `Original: ${original}` : ""].filter(Boolean).join(" · ") || valor} className={cx(tono === "danger" && "is-mal", tono === "aviso" && "is-aviso")}>
      {valor}
    </td>);
}
