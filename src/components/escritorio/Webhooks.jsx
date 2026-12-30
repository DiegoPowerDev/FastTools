"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { Braces, ClipboardCopy, Plus, RefreshCw, Repeat2, Send, Terminal, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copiar, Elegir } from "./Archivo";
import { abrirHerramienta } from "./puenteCuenta";
import { LoginForm } from "./puenteCuenta";
import { Btn, cx, Input, Pulse, Segmented } from "./ui";
import { escribirJson, leerJson } from "./datos";
import { useLocal } from "./puente";
import { api, cabecerasUtiles, comoCurl, conParametros, cuerpoJson, esFormulario, urlDe } from "./webhooks";
import { useAccount } from "./puenteCuenta";
import { useDatos } from "./estado";
import { toast } from "./puente";
import { confirmar } from "./puente";
import { pedir } from "./puenteCuenta";
import { Loading } from "./puenteCuenta";
const mensaje = (e) => (e instanceof Error ? e.message : String(e));
const fallo = (e) => toast(mensaje(e), "danger");
const RAPIDO = 3000;
const LENTO = 15000;
const CALMA = 5 * 60000; // sin novedades este tiempo, se consulta más despacio
const RESPUESTAS = [
    { value: "200", label: "Responder 200 (todo bien)" },
    { value: "400", label: "Simular error 400" },
    { value: "401", label: "Simular error 401" },
    { value: "500", label: "Simular error 500" },
];
export default function Webhooks({ expanded = false }) {
    const { user, ready } = useAccount();
    if (!ready)
        return <Loading text="Comprobando tu sesión…"/>;
    if (!user)
        return (<div className="mx-auto flex h-full max-w-sm items-center">
        <LoginForm />
      </div>);
    return <Panel key={user.uid} expanded={expanded}/>;
}
function Panel({ expanded }) {
    const [hooks, setHooks] = useState(null);
    const [max, setMax] = useState(5);
    const [error, setError] = useState("");
    const [elegido, setElegido] = useLocal("ft-webhooks-elegido", "");
    const [nombre, setNombre] = useState("");
    const [creando, setCreando] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const cargar = useCallback(() => {
        setError("");
        api.lista().then((r) => (setHooks(r.hooks), setMax(r.max)), (e) => setError(mensaje(e)));
    }, []);
    useEffect(cargar, [cargar]);
    const hook = hooks?.find((h) => h.id === elegido) ?? hooks?.[0];
    const crear = async () => {
        setOcupado(true);
        try {
            const h = await api.crear(nombre.trim() || `Dirección ${(hooks?.length ?? 0) + 1}`);
            setHooks((l) => [...(l ?? []), h]);
            setElegido(h.id);
            setNombre("");
            setCreando(false);
        }
        catch (e) {
            fallo(e);
        }
        setOcupado(false);
    };
    const eliminar = async (h) => {
        if (!(await confirmar(`¿Eliminar «${h.name}» y todo lo que recibió? Lo que siga enviando a esa dirección dará error.`)))
            return;
        api.borrar(h.id).then(() => setHooks((l) => (l ?? []).filter((x) => x.id !== h.id)), fallo);
    };
    const responder = (h, status) => api.cambiar(h.id, { status }).then((n) => setHooks((l) => (l ?? []).map((x) => (x.id === n.id ? n : x))), fallo);
    if (error)
        return (<div className="flex flex-col items-start gap-3">
        <p role="alert" className="ft-alert tone-warn text-sm">{error}</p>
        <Btn onClick={cargar}>
          <RefreshCw size={14}/> Reintentar
        </Btn>
      </div>);
    if (!hooks)
        return <Loading text="Buscando tus direcciones…"/>;
    const formulario = (<form onSubmit={(e) => (e.preventDefault(), crear())} className="flex w-full max-w-md items-center gap-2">
      <Input autoFocus={creando} maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre, p. ej. Formulario de la landing" aria-label="Nombre de la dirección"/>
      <Btn type="submit" variant="solid" disabled={ocupado}>
        <Plus size={14}/> {ocupado ? "Creando…" : "Crear"}
      </Btn>
    </form>);
    if (!hook)
        return (<div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <p className="text-base text-ft-ink">Crea una dirección para recibir webhooks</p>
        <p className="max-w-md text-sm leading-relaxed text-ft-muted">Pégala en un formulario, en Make, en Zapier o en tu CRM y verás aquí, al momento, lo que envían.</p>
        {formulario}
      </div>);
    return (<div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Elegir label="Dirección" className="max-w-56" value={hook.id} onChange={setElegido} options={hooks.map((h) => ({ value: h.id, label: h.name }))}/>
        <Elegir label="Qué responde a quien envía" value={String(hook.status)} onChange={(v) => responder(hook, Number(v))} options={RESPUESTAS}/>
        <span className="ml-auto flex gap-1.5">
          <button type="button" className="ft-icon-btn" aria-label="Nueva dirección" title={hooks.length >= max ? `Máximo ${max} direcciones` : "Nueva dirección"} aria-expanded={creando} disabled={hooks.length >= max} onClick={() => setCreando(!creando)}>
            <Plus size={15}/>
          </button>
          <button type="button" className="ft-icon-btn" aria-label={`Eliminar ${hook.name}`} title="Eliminar esta dirección" onClick={() => eliminar(hook)}>
            <Trash2 size={15}/>
          </button>
        </span>
      </div>
      {creando && formulario}
      <div className="flex items-center gap-2">
        <code className="ft-caja min-w-0 flex-1 select-text truncate px-2.5 py-2 font-mono text-xs text-ft-ink" title={urlDe(hook)}>
          {urlDe(hook)}
        </code>
        <Btn size="sm" variant="solid" onClick={() => copiar(urlDe(hook), "Dirección copiada")}>
          <ClipboardCopy size={13}/> Copiar
        </Btn>
      </div>
      <Envios key={hook.id} hook={hook} expanded={expanded} onPerdida={cargar}/>
    </div>);
}
function Envios({ hook, expanded, onPerdida }) {
    const [lista, setLista] = useState(null); // del más nuevo al más antiguo
    const [error, setError] = useState("");
    const [sel, setSel] = useState("");
    const [probando, setProbando] = useState(false);
    const datos = useRef(new Map());
    const mirar = useRef(() => { });
    useEffect(() => {
        let vivo = true;
        let reloj;
        let enCurso = false;
        let novedad = Date.now();
        const ronda = async () => {
            clearTimeout(reloj);
            if (!vivo || enCurso || document.hidden)
                return; // al volver a verse, sigue
            enCurso = true;
            try {
                const m = datos.current;
                let r = await api.envios(hook.id, [...m.keys()].sort().pop());
                for (;;) {
                    if (!vivo)
                        return;
                    if (r.events.length)
                        novedad = Date.now();
                    r.events.forEach((e) => m.set(e.id, e));
                    const ultimo = r.events[r.events.length - 1]?.id;
                    if (!r.more || !ultimo)
                        break;
                    r = await api.envios(hook.id, ultimo);
                }
                const siguen = new Set(r.ids);
                for (const id of m.keys())
                    if (!siguen.has(id))
                        m.delete(id);
                // Llegó a la vez que otro y quedó por detrás: se piden todos de nuevo
                if (r.ids.some((id) => !m.has(id)))
                    (await api.envios(hook.id)).events.forEach((e) => m.set(e.id, e));
                if (!vivo)
                    return;
                setLista([...m.values()].sort((a, b) => (a.id < b.id ? 1 : -1)));
                setError("");
            }
            catch (e) {
                if (vivo)
                    setError(mensaje(e));
                if (/no existe/.test(mensaje(e)))
                    return onPerdida();
            }
            finally {
                enCurso = false;
                if (vivo)
                    reloj = setTimeout(ronda, Date.now() - novedad > CALMA ? LENTO : RAPIDO);
            }
        };
        mirar.current = () => ((novedad = Date.now()), ronda());
        const alVer = () => !document.hidden && mirar.current();
        ronda();
        document.addEventListener("visibilitychange", alVer);
        return () => {
            vivo = false;
            clearTimeout(reloj);
            document.removeEventListener("visibilitychange", alVer);
        };
    }, [hook.id, onPerdida]);
    const quitar = (id) => {
        datos.current.delete(id);
        setLista((l) => l && l.filter((e) => e.id !== id));
    };
    const borrar = (id) => api.borrarEnvio(hook.id, id).then(() => quitar(id), fallo);
    const vaciar = async () => {
        if (!(await confirmar("¿Eliminar todos los envíos recibidos en esta dirección?")))
            return;
        api.borrarEnvio(hook.id, "all").then(() => (datos.current.clear(), setLista([])), fallo);
    };
    const probar = async () => {
        setProbando(true);
        const r = await pedir({ url: urlDe(hook), method: "POST", body: { evento: "contacto.creado", contacto: { nombre: "Contacto de prueba", correo: "prueba@example.com", telefono: "+51987654321", etiquetas: ["landing", "prueba"] } } });
        if ("error" in r)
            toast(r.error, "danger");
        mirar.current();
        setProbando(false);
    };
    const envio = lista?.find((e) => e.id === sel) ?? lista?.[0];
    return (<>
      <div className="flex flex-wrap items-center gap-2 text-xs text-ft-muted">
        <Pulse tone={error ? "danger" : "ok"}/>
        <span role="status">{error || (lista?.length ? `${lista.length === 1 ? "1 envío" : `${lista.length} envíos`} · en vivo` : "Esperando envíos…")}</span>
        <span className="ml-auto flex gap-2">
          <Btn size="sm" onClick={probar} disabled={probando}>
            <Send size={13}/> {probando ? "Enviando…" : "Enviar prueba"}
          </Btn>
          {!!lista?.length && (<Btn size="sm" onClick={vaciar}>
              <Trash2 size={13}/> Vaciar
            </Btn>)}
        </span>
      </div>
      {!envio ? (<div className="ft-caja grid min-h-0 flex-1 place-items-center p-6 text-center text-sm leading-relaxed text-ft-muted">
          <p className="max-w-md">Pega la dirección donde quieras probar y envía algo. Se guardan los últimos 50 envíos durante 7 días. Es para pruebas: no la dejes conectada a un formulario real.</p>
        </div>) : (<div className={cx("grid min-h-0 flex-1 gap-3", expanded ? "grid-cols-[20rem_minmax(0,1fr)]" : "grid-rows-[minmax(5.5rem,1fr)_minmax(0,3fr)]")}>
          <ul className="ft-caja min-h-0 overflow-auto p-1">
            {lista.map((e) => (<li key={e.id}>
                <button type="button" onClick={() => setSel(e.id)} aria-pressed={e.id === envio.id} className={cx("ft-rama w-full gap-2 px-2 py-1.5 text-left font-mono text-xs", e.id === envio.id && "is-on")}>
                  <span className="w-14 shrink-0 font-semibold text-ft-accent">{e.method}</span>
                  <span className="min-w-0 flex-1 truncate text-ft-ink">{e.body.slice(0, 200).replace(/\s+/g, " ") || (e.query.length ? `?${new URLSearchParams(e.query)}` : "Sin contenido")}</span>
                  {e.replied >= 400 && <span className="text-ft-warn">{e.replied}</span>}
                  <span className="shrink-0 text-ft-muted">{cuando(e.time)}</span>
                </button>
              </li>))}
          </ul>
          <Detalle key={envio.id} e={envio} hook={hook} onBorrar={() => borrar(envio.id)}/>
        </div>)}
    </>);
}
const cuando = (t) => {
    const d = new Date(t);
    const hora = d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    return d.toDateString() === new Date().toDateString() ? hora : `${d.toLocaleDateString("es", { day: "numeric", month: "short" })} ${hora}`;
};
function Detalle({ e, hook, onBorrar }) {
    const [parte, setParte] = useState(!e.body && e.query.length ? "parametros" : "cuerpo");
    const [reenviar, setReenviar] = useState(false);
    const json = useMemo(() => cuerpoJson(e), [e]);
    const legible = useMemo(() => {
        const n = json && !esFormulario(e) ? leerJson(json).nodo : null;
        return n ? escribirJson(n) : e.body;
    }, [json, e]);
    const pares = parte === "cabeceras" ? e.headers : parte === "parametros" ? e.query : esFormulario(e) ? [...new URLSearchParams(e.body)] : null;
    return (<div className="flex min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Parte del envío" size="sm" value={parte} onChange={setParte} options={[
            { value: "cuerpo", label: "Contenido" },
            { value: "parametros", label: `Parámetros ${e.query.length}` },
            { value: "cabeceras", label: `Cabeceras ${e.headers.length}` },
        ]}/>
        <span className="ml-auto flex gap-1.5">
          <button type="button" className="ft-icon-btn" aria-label="Copiar el contenido" title="Copiar el contenido" disabled={!e.body || e.binary} onClick={() => copiar(legible, "Contenido copiado")}>
            <ClipboardCopy size={15}/>
          </button>
          <button type="button" className="ft-icon-btn" aria-label="Copiar como cURL" title="Copiar como cURL" onClick={() => copiar(comoCurl(e, urlDe(hook)), "Comando cURL copiado")}>
            <Terminal size={15}/>
          </button>
          <button type="button" className="ft-icon-btn" aria-label="Reenviar a otra dirección" title="Reenviar a otra dirección" aria-expanded={reenviar} onClick={() => setReenviar(!reenviar)}>
            <Repeat2 size={15}/>
          </button>
          <button type="button" className="ft-icon-btn" aria-label="Eliminar este envío" title="Eliminar este envío" onClick={onBorrar}>
            <Trash2 size={15}/>
          </button>
        </span>
      </div>
      {reenviar && <Reenviar e={e}/>}
      <div className="ft-caja min-h-0 flex-1 select-text overflow-auto">
        {pares ? (pares.length ? (<dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 p-3 font-mono text-xs">
              {pares.map(([k, v], i) => (<div key={i} className="contents">
                  <dt className="break-all text-ft-accent">{k}</dt>
                  <dd className="break-all text-ft-ink">{v}</dd>
                </div>))}
            </dl>) : (<p className="p-3 text-sm text-ft-muted">{parte === "parametros" ? "La dirección llegó sin parámetros." : "Sin contenido."}</p>)) : e.binary ? (<p className="p-3 text-sm text-ft-muted">Es un archivo o contenido binario ({e.size} bytes): no se puede mostrar.</p>) : (<pre className="whitespace-pre-wrap break-all p-3 font-mono text-xs text-ft-ink">{legible || "Sin contenido."}</pre>)}
      </div>
      {json && (<Btn size="sm" onClick={() => (useDatos.setState({ texto: esFormulario(e) ? json : legible, modo: "ver", vista: "arbol" }), abrirHerramienta("datos"))}>
          <Braces size={13}/> Copiar rutas en Datos y JSON
        </Btn>)}
    </div>);
}
function Reenviar({ e }) {
    const [url, setUrl] = useLocal("ft-webhooks-destino", "");
    const [estado, setEstado] = useState(null);
    const [ocupado, setOcupado] = useState(false);
    const enviar = async () => {
        setOcupado(true);
        setEstado(null);
        const r = await pedir({ url: conParametros(url.trim(), e), method: e.method, headers: Object.fromEntries(cabecerasUtiles(e)), body: e.body || undefined });
        if ("error" in r)
            setEstado({ ok: false, texto: r.error });
        else
            setEstado({ ok: r.status < 400, texto: `Respondió ${r.status} en ${r.ms} ms` });
        setOcupado(false);
    };
    if (e.binary)
        return <p className="ft-alert tone-warn text-xs">Un envío binario no se puede reenviar.</p>;
    return (<form onSubmit={(ev) => (ev.preventDefault(), enviar())} className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <Input className="!h-8 font-mono !text-xs" value={url} onChange={(ev) => setUrl(ev.target.value)} placeholder="https://… o http://localhost:3000/webhook" aria-label="Dirección de destino"/>
        <Btn size="sm" type="submit" className="!h-8" disabled={ocupado || !url.trim()}>
          {ocupado ? "Enviando…" : "Reenviar"}
        </Btn>
      </div>
      {estado && (<p role="status" className={cx("text-xs", estado.ok ? "text-ft-ok" : "text-ft-danger")}>
          {estado.texto}
        </p>)}
    </form>);
}
