"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { AlignLeft, ClipboardCopy, FolderOpen, ListTree, Minimize2, Save, Search, Trash2 } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import ArbolJson, { Valor } from "./ArbolJson";
import { BotonArchivo, copiar, Elegir, Soltar } from "./Archivo";
import { Area, Btn, cx, Input, Label, Segmented } from "./ui";
import { aTabla, comoTexto, comparar, decodificar, deTabla, escribirCsv, escribirJson, FORMATOS, leerCsv, leerJson, listas, rutaComo, rutaLegible } from "./datos";
import { useLocal } from "./puente";
import { saveFile } from "./puente";
import { useDatos } from "./estado";
import { toast } from "./puente";
const poner = useDatos.setState;
const abrir = (campo) => async (f) => poner({ [campo]: decodificar(new Uint8Array(await f.arrayBuffer())) });
const JSONS = ".json,.txt,application/json,text/plain";
const leer = (s) => (s.trim() ? leerJson(s) : {});
/** Lectura diferida: escribir en un JSON grande no se atasca */
function useJson(s) {
    const d = useDeferredValue(s);
    return useMemo(() => leer(d), [d]);
}
function Fallo({ e }) {
    return (<p role="alert" className="ft-alert tone-danger text-xs">
      Línea {e.linea}, columna {e.columna}: {e.mensaje}
    </p>);
}
export default function Datos({ expanded = false }) {
    const modo = useDatos((s) => s.modo);
    return (<div className="flex h-full min-h-0 flex-col gap-3">
      <Segmented label="Qué hacer" size="sm" value={modo} onChange={(m) => poner({ modo: m })} options={[{ value: "ver", label: "Ver y copiar rutas" }, { value: "comparar", label: "Comparar" }, { value: "csv", label: "JSON ↔ CSV" }]}/>
      {modo === "ver" ? <Ver expanded={expanded}/> : modo === "comparar" ? <Comparar /> : <Csv />}
    </div>);
}
function Ver({ expanded }) {
    const texto = useDatos((s) => s.texto);
    const { nodo, error } = useJson(texto);
    const vista = useDatos((s) => s.vista);
    const setVista = (v) => poner({ vista: v });
    const [formato, setFormato] = useLocal("ft-datos-formato", "make");
    const [modulo, setModulo] = useLocal("ft-datos-modulo", 1);
    const [busqueda, setBusqueda] = useState("");
    const [sel, setSel] = useState(null);
    const escrita = sel ? rutaComo(sel.ruta, formato, modulo) : "";
    const elegir = (ruta, n) => {
        setSel({ ruta, nodo: n });
        if (ruta.length)
            copiar(rutaComo(ruta, formato, modulo), "Ruta copiada");
    };
    const dar = (sangria) => {
        const r = leerJson(texto);
        if (r.nodo)
            poner({ texto: escribirJson(r.nodo, sangria) });
        else
            toast(`Línea ${r.error.linea}: ${r.error.mensaje}`, "danger");
    };
    const conTexto = expanded || vista === "texto";
    const conArbol = expanded || vista === "arbol";
    return (<>
      <div className="flex flex-wrap items-center gap-2">
        {!expanded && <Segmented label="Vista" size="sm" value={vista} onChange={setVista} options={[{ value: "texto", label: "Texto" }, { value: "arbol", label: "Campos" }]}/>}
        <Btn size="sm" onClick={() => dar(2)} disabled={!texto}>
          <AlignLeft size={13}/> Ordenar
        </Btn>
        <Btn size="sm" onClick={() => dar(0)} disabled={!texto}>
          <Minimize2 size={13}/> Compactar
        </Btn>
        <BotonArchivo onFile={abrir("texto")} accept={JSONS}>
          <FolderOpen size={13}/> Abrir
        </BotonArchivo>
        <span className="ml-auto flex gap-1.5">
          <button type="button" className="ft-icon-btn" aria-label="Copiar el JSON" title="Copiar el JSON" disabled={!texto} onClick={() => copiar(texto, "JSON copiado")}>
            <ClipboardCopy size={15}/>
          </button>
          <button type="button" className="ft-icon-btn" aria-label="Guardar el JSON" title="Guardar el JSON" disabled={!texto} onClick={() => saveFile("datos.json", texto, "json", "JSON")}>
            <Save size={15}/>
          </button>
          <button type="button" className="ft-icon-btn" aria-label="Vaciar" title="Vaciar" disabled={!texto} onClick={() => (poner({ texto: "" }), setSel(null), setVista("texto"))}>
            <Trash2 size={15}/>
          </button>
        </span>
      </div>
      {error && <Fallo e={error}/>}
      <Soltar onFile={abrir("texto")} className={cx("grid min-h-0 flex-1 gap-3", expanded && "grid-cols-2")}>
        {conTexto && <Area aria-label="JSON" className="h-full font-mono !text-xs" value={texto} onChange={(e) => poner({ texto: e.target.value })} placeholder="Pega aquí la respuesta de una API o suelta un archivo .json"/>}
        {conArbol && (<div className="flex min-h-0 flex-col gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ft-muted"/>
              <Input className="!h-8 pl-8 !text-xs" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar un campo o un valor" aria-label="Buscar un campo o un valor" disabled={!nodo}/>
            </div>
            <div className="ft-caja min-h-0 flex-1 overflow-auto">
              {nodo ? (<ArbolJson key={texto.length} nodo={nodo} busqueda={busqueda} elegida={sel ? rutaLegible(sel.ruta) : ""} onElegir={elegir}/>) : (<p className="p-3 text-sm text-ft-muted">{error ? "Corrige el JSON para ver sus campos." : "Pega un JSON y haz clic en un campo para copiar su ruta."}</p>)}
            </div>
          </div>)}
      </Soltar>
      {conArbol && (<div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="Ruta para" size="sm" value={formato} onChange={setFormato} options={FORMATOS}/>
            {formato === "make" && (<label className="flex items-center gap-1.5 text-xs text-ft-muted">
                Módulo
                <Input type="number" min={1} className="!h-7 !w-16 !px-2 !text-xs" value={modulo} onChange={(e) => setModulo(Math.max(1, Math.floor(Number(e.target.value)) || 1))}/>
              </label>)}
          </div>
          {sel && (<div className="flex items-center gap-2">
              <code className="ft-caja min-w-0 flex-1 select-text truncate px-2.5 py-1.5 font-mono text-xs text-ft-ink" title={escrita}>
                {escrita || "(todo)"}
              </code>
              <Btn size="sm" disabled={!escrita} onClick={() => copiar(escrita, "Ruta copiada")}>
                Ruta
              </Btn>
              <Btn size="sm" onClick={() => copiar(sel.nodo.t === "obj" || sel.nodo.t === "arr" ? escribirJson(sel.nodo) : comoTexto(sel.nodo), "Valor copiado")}>
                Valor
              </Btn>
            </div>)}
          {(formato === "make" || formato === "ghl") && sel && <p className="text-[11px] text-ft-muted">La primera vez, compara la ruta con la que muestra {formato === "make" ? "Make" : "GoHighLevel"} al elegir el campo.</p>}
        </div>)}
    </>);
}
const TIPOS = { nuevo: ["Nuevo", "tone-ok"], falta: ["Falta", "tone-danger"], cambia: ["Cambia", "tone-warn"], tipo: ["Otro tipo", "tone-warn"] };
function Comparar() {
    const { texto, otro } = useDatos();
    const a = useJson(texto);
    const b = useJson(otro);
    const r = useMemo(() => (a.nodo && b.nodo ? comparar(a.nodo, b.nodo) : null), [a.nodo, b.nodo]);
    return (<>
      <div className="grid min-h-0 flex-[2] grid-cols-2 gap-3 max-sm:grid-cols-1">
        {["texto", "otro"].map((k) => (<Soltar key={k} onFile={abrir(k)} className="flex min-h-0 flex-col gap-2">
            <Label right={<BotonArchivo onFile={abrir(k)} accept={JSONS}>Abrir</BotonArchivo>}>{k === "texto" ? "Antes" : "Ahora"}</Label>
            <Area aria-label={k === "texto" ? "JSON de antes" : "JSON de ahora"} className="min-h-0 flex-1 font-mono !text-xs" value={k === "texto" ? texto : otro} onChange={(e) => poner({ [k]: e.target.value })} placeholder={k === "texto" ? "Primera respuesta" : "Segunda respuesta"}/>
            {(k === "texto" ? a : b).error && <Fallo e={(k === "texto" ? a : b).error}/>}
          </Soltar>))}
      </div>
      <div className="ft-caja min-h-0 flex-[3] overflow-auto p-2" aria-live="polite">
        {!r ? (<p className="p-2 text-sm text-ft-muted">Pega dos respuestas para ver qué campos cambian. El orden de los campos no importa.</p>) : !r.length ? (<p className="ft-alert tone-ok text-sm">Las dos respuestas tienen los mismos datos.</p>) : (<>
            <p className="px-2 pb-2 text-xs text-ft-muted">{r.length === 1 ? "1 diferencia" : `${r.length} diferencias`}{r.length > 300 ? ": se muestran las 300 primeras" : ""}</p>
            <ul className="flex flex-col gap-1 font-mono text-xs">
              {r.slice(0, 300).map((c, i) => (<li key={i} className="ft-row flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cx("ft-badge !px-1.5 !py-0.5 !text-[10px]", TIPOS[c.tipo][1])}>{TIPOS[c.tipo][0]}</span>
                  <span className="break-all text-ft-accent">{rutaLegible(c.ruta)}</span>
                  <span className="min-w-0 break-all">
                    {c.antes && <Valor nodo={c.antes} largo={80}/>}
                    {c.antes && c.ahora && <span className="text-ft-muted"> → </span>}
                    {c.ahora && <Valor nodo={c.ahora} largo={80}/>}
                  </span>
                </li>))}
            </ul>
          </>)}
      </div>
    </>);
}
export function VistaTabla({ tabla, filas = 50 }) {
    return (<table className="ft-tabla">
      <thead>
        <tr>
          {tabla.columnas.map((c) => (<th key={c}>{c}</th>))}
        </tr>
      </thead>
      <tbody>
        {tabla.filas.slice(0, filas).map((f, i) => (<tr key={i}>
            {f.map((v, k) => (<td key={k} title={v}>
                {v}
              </td>))}
          </tr>))}
      </tbody>
    </table>);
}
function Csv() {
    const { texto, csv } = useDatos();
    const [hacia, setHacia] = useState("csv");
    const [cual, setCual] = useState("0");
    const [sep, setSep] = useLocal("ft-datos-sep", ",");
    const [detectar, setDetectar] = useState(false);
    const { nodo, error } = useJson(texto);
    const opciones = useMemo(() => (nodo ? listas(nodo) : []), [nodo]);
    const elegida = opciones[Number(cual)] ?? opciones[0];
    const salida = useMemo(() => (nodo ? aTabla(elegida?.nodo ?? nodo) : null), [nodo, elegida]);
    const csvLento = useDeferredValue(csv);
    const entrada = useMemo(() => (csvLento.trim() ? leerCsv(csvLento) : null), [csvLento]);
    const abrirTabla = async (f) => {
        try {
            const b = new Uint8Array(await f.arrayBuffer());
            // Un Excel es un ZIP: empieza por «PK»
            poner({ csv: b[0] === 0x50 && b[1] === 0x4b ? escribirCsv((await import("./excel")).leerExcel(b)[0].tabla) : decodificar(b) });
        }
        catch (e) {
            toast(e instanceof Error ? e.message : String(e), "danger");
        }
    };
    const comoCsv = () => escribirCsv(salida, sep);
    const comoJson = () => escribirJson(deTabla(entrada, detectar));
    const cabeza = (<Segmented label="Convertir a" size="sm" value={hacia} onChange={setHacia} options={[{ value: "csv", label: "De JSON a CSV" }, { value: "json", label: "De CSV a JSON" }]}/>);
    if (hacia === "csv")
        return (<>
        <div className="flex flex-wrap items-center gap-2">
          {cabeza}
          <BotonArchivo onFile={abrir("texto")} accept={JSONS}>
            <FolderOpen size={13}/> Abrir
          </BotonArchivo>
        </div>
        <Soltar onFile={abrir("texto")} className="flex min-h-0 flex-[2]">
          <Area aria-label="JSON" className="h-full font-mono !text-xs" value={texto} onChange={(e) => poner({ texto: e.target.value })} placeholder="Pega un JSON con una lista de elementos"/>
        </Soltar>
        {error && <Fallo e={error}/>}
        {salida && (<>
            <div className="flex flex-wrap items-center gap-2">
              {opciones.length > 1 && <Elegir label="Lista que se convierte" value={cual} onChange={setCual} options={opciones.map((o, i) => ({ value: String(i), label: `${rutaLegible(o.ruta)} (${o.nodo.v.length})` }))}/>}
              <Segmented label="Separador" size="sm" value={sep} onChange={setSep} options={[{ value: ",", label: "Comas" }, { value: ";", label: "Punto y coma" }]}/>
              <span className="ml-auto flex gap-2">
                <Btn size="sm" onClick={() => copiar(comoCsv(), "CSV copiado")}>
                  <ClipboardCopy size={13}/> Copiar
                </Btn>
                {/* La marca inicial hace que Excel lea bien las tildes */}
                <Btn size="sm" variant="solid" onClick={() => saveFile("datos.csv", `\ufeff${comoCsv()}`, "csv", "CSV")}>
                  <Save size={13}/> Guardar
                </Btn>
              </span>
            </div>
            <div className="ft-caja min-h-0 flex-[3] overflow-auto">
              <VistaTabla tabla={salida}/>
            </div>
            <p className="text-[11px] text-ft-muted">
              {salida.filas.length} filas y {salida.columnas.length} columnas{salida.filas.length > 50 ? ". Se muestran las 50 primeras" : ""}
            </p>
          </>)}
      </>);
    return (<>
      <div className="flex flex-wrap items-center gap-2">
        {cabeza}
        <BotonArchivo onFile={abrirTabla} accept=".csv,.tsv,.txt,.xlsx">
          <FolderOpen size={13}/> Abrir CSV o Excel
        </BotonArchivo>
      </div>
      <Soltar onFile={abrirTabla} className="flex min-h-0 flex-[2]">
        <Area aria-label="CSV" className="h-full font-mono !text-xs" value={csv} onChange={(e) => poner({ csv: e.target.value })} placeholder="Pega un CSV o copia celdas de Excel. La primera fila son los nombres de los campos"/>
      </Soltar>
      {entrada && (<>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="ft-chip" aria-pressed={detectar} onClick={() => setDetectar(!detectar)} title="Los teléfonos, los números largos y los que empiezan por cero siguen siendo texto">
              Detectar números y sí/no
            </button>
            <span className="ml-auto flex gap-2">
              <Btn size="sm" onClick={() => copiar(comoJson(), "JSON copiado")}>
                <ClipboardCopy size={13}/> Copiar
              </Btn>
              <Btn size="sm" onClick={() => saveFile("datos.json", comoJson(), "json", "JSON")}>
                <Save size={13}/> Guardar
              </Btn>
              <Btn size="sm" variant="solid" onClick={() => poner({ texto: comoJson(), modo: "ver", vista: "arbol" })}>
                <ListTree size={13}/> Ver campos
              </Btn>
            </span>
          </div>
          <pre className="ft-code min-h-0 flex-[3] overflow-auto">{escribirJson(deTabla({ ...entrada, filas: entrada.filas.slice(0, 20) }, detectar))}</pre>
          <p className="text-[11px] text-ft-muted">
            {entrada.filas.length} elementos{entrada.filas.length > 20 ? ". Se muestran los 20 primeros" : ""}
          </p>
        </>)}
    </>);
}
