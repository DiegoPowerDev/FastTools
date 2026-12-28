import { useEffect, useMemo, useState } from "react";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import styles from "../style.module.css";
import toast from "react-hot-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DialogClose } from "@radix-ui/react-dialog";
import {
  IconCopy,
  IconCode,
  IconTextWrap,
  IconLoader2,
  IconFolders,
  IconDeviceFloppy,
  IconVariable,
  IconArrowsMaximize,
  IconHistory,
  IconPin,
  IconPinnedOff,
  IconTrash,
} from "@tabler/icons-react";
import {
  CollectionsDialog,
  CollectionsList,
  EnvDialog,
  SaveRequestDialog,
  applyEnv,
  hasVars,
  METHOD_COLOR,
} from "./ApiCollections";
import { generateCode, loadHistory, saveHistory, HISTORY_MAX, diffLines, comparableBody } from "./apiUtils";

const METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"];
const LANGS = [
  ["curl", "cURL"],
  ["fetch", "fetch"],
  ["axios", "axios"],
];

// Intenta JSON estricto; si falla, repara lo típico (claves sin comillas,
// comillas simples, comas finales). Nunca toca un JSON que ya es válido.
function repairJSON(text) {
  const trimmed = text.trim();
  if (!trimmed) return "";
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    let fixed = trimmed
      .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_, s) => JSON.stringify(s)) // 'texto' -> "texto"
      .replace(/([{,]\s*)([A-Za-z0-9_$-]+)\s*:/g, '$1"$2":') // clave: -> "clave":
      .replace(/,(\s*[}\]])/g, "$1"); // coma final
    return JSON.stringify(JSON.parse(fixed), null, 2);
  }
}

const statusColor = (s) =>
  s >= 500 ? "#f87171" : s >= 400 ? "#fb923c" : s >= 300 ? "#facc15" : s >= 200 ? "#4ade80" : "#94a3b8";

const formatBytes = (n) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;

const timeAgo = (t) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(t).toLocaleDateString("es", { day: "numeric", month: "short" });
};

const responseText = (response) =>
  response && !response.error
    ? typeof response.data === "string"
      ? response.data
      : JSON.stringify(response.data, null, 2)
    : "";

export default function Rest({
  theme,
  textTheme,
  api,
  setApi,
  apiCollections = [],
  setApiCollections,
  apiEnv,
  setApiEnv,
  expanded = false,
}) {
  const [method, setMethod] = useState("GET");
  const [headers, setHeaders] = useState("");
  const [body, setBody] = useState("");
  const [headersError, setHeadersError] = useState(null);
  const [bodyError, setBodyError] = useState(null);
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(null); // "collections" | "save" | "env" | "history" | "code"
  const [loaded, setLoaded] = useState(null); // { id, name, collectionId }
  const [history, setHistory] = useState([]);
  const [pinned, setPinned] = useState(null); // respuesta fijada para comparar
  const [side, setSide] = useState("collections"); // barra lateral ampliada

  useEffect(() => setHistory(loadHistory()), []);

  const envs = apiEnv?.envs ?? [];
  const env = envs[apiEnv?.active ?? 0] ?? envs[0];
  const vars = env?.vars ?? [];
  const usesVars = hasVars(api) || hasVars(headers) || hasVars(body);
  const resolvedUrl = applyEnv(api, vars).text;
  const hasBody = method !== "GET" && method !== "HEAD";

  // Sustituye {{variables}} del entorno activo; avisa de las que faltan
  const resolve = (quiet = false) => {
    const u = applyEnv(api, vars);
    const h = applyEnv(headers, vars);
    const b = applyEnv(body, vars);
    const missing = [...new Set([...u.missing, ...h.missing, ...(hasBody ? b.missing : [])])];
    if (missing.length) {
      if (!quiet) toast.error(`Variables sin definir en “${env?.name ?? "el entorno"}”: ${missing.join(", ")}`);
      return null;
    }
    return { url: u.text, headers: h.text, body: b.text };
  };

  const fillRequest = (r) => {
    setMethod(r.method || "GET");
    setApi(r.url || "");
    setHeaders(r.headers || "");
    setBody(r.body || "");
    setHeadersError(null);
    setBodyError(null);
  };
  const loadRequest = (r, c) => {
    fillRequest(r);
    setLoaded({ id: r.id, name: r.name, collectionId: c.id });
    toast.success(`Cargada: ${r.name || r.url}`);
  };
  const loadFromHistory = (h) => {
    fillRequest(h);
    setLoaded(null);
    setPanel(null);
    toast.success("Petición del historial cargada");
  };

  const validate = (value, setError) => {
    try {
      // Las {{variables}} se validan como si fueran un texto cualquiera
      const probe = value.replace(/"[^"\n]*\{\{[^}]*\}\}[^"\n]*"/g, '"x"').replace(/\{\{\s*[\w.-]+\s*\}\}/g, "0");
      if (probe.trim() !== "") JSON.parse(probe);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const format = (value, setValue, setError, stringifyValues) => {
    try {
      let out = repairJSON(value);
      if (stringifyValues && out) {
        const parsed = JSON.parse(out);
        for (const k in parsed) if (typeof parsed[k] !== "string") parsed[k] = String(parsed[k]);
        out = JSON.stringify(parsed, null, 2);
      }
      setValue(out);
      setError(null);
    } catch (err) {
      setError(err.message);
      toast.error("No se pudo corregir el formato.");
    }
  };

  const parsedHeaders = (text = headers) => JSON.parse(text.trim() || "{}");

  const addHistory = (entry) =>
    setHistory((list) => {
      // Una misma petición seguida no se repite: se actualiza arriba
      const same = (h) => h.method === entry.method && h.url === entry.url && h.headers === entry.headers && h.body === entry.body;
      const next = [entry, ...list.filter((h) => !same(h))].slice(0, HISTORY_MAX);
      saveHistory(next);
      return next;
    });

  const handleSend = async () => {
    if (!api) return toast.error("Escribe una URL");
    const r = resolve();
    if (!r) return;
    let h, b;
    try {
      h = parsedHeaders(r.headers);
      b = hasBody && r.body.trim() ? JSON.parse(r.body) : undefined;
    } catch {
      return toast.error("Primero corrige el JSON de las cabeceras o del cuerpo");
    }

    setLoading(true);
    setResponse(null);
    let result;
    try {
      const res = await fetch("/api/proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: r.url, method, headers: h, body: b }),
      });
      result = await res.json();
    } catch (err) {
      result = { error: err.message };
    } finally {
      setLoading(false);
    }
    setResponse(result);
    addHistory({
      id: crypto.randomUUID(),
      at: Date.now(),
      method,
      url: api,
      headers,
      body: hasBody ? body : "",
      status: result?.status ?? null,
      ms: result?.ms ?? null,
      error: !!result?.error,
    });
  };

  const onKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSend();
    }
  };

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado`);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  // Petición lista para generar código (con variables resueltas si se puede)
  const codeRequest = useMemo(() => {
    if (!api) return null;
    const r = resolve(true) ?? { url: api, headers, body };
    let h = {};
    try {
      h = JSON.parse(r.headers.trim() || "{}");
    } catch {
      return { invalid: true };
    }
    return { method, url: r.url, headers: h, body: hasBody ? r.body : "" };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, headers, body, method, vars]);

  const pin = () => {
    if (!response || response.error) return;
    setPinned({ ...response, label: `${method} ${resolvedUrl}`, at: Date.now() });
    toast.success("Respuesta fijada: envía otra para compararlas");
  };

  const bodyText = responseText(response);

  const fieldStyle = {
    color: textTheme,
    "--theme": textTheme,
    backgroundColor: theme,
    outline: `1px solid ${textTheme}90`,
  };

  const smallBtn = "text-xs font-bold px-2 py-1 rounded-[3px] hover:opacity-80 disabled:opacity-20";
  const outlineBtn = { color: textTheme, outline: `1px solid ${textTheme}50` };

  /* ---------- Editor de la petición ---------- */
  const toolbarRow = (
    <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
      {!expanded && (
        <>
          <button type="button" onClick={() => setPanel("collections")} style={outlineBtn} className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold uppercase hover:opacity-80">
            <IconFolders size={14} /> Colecciones
            <span className="opacity-60">{apiCollections.reduce((n, c) => n + (c.requests?.length ?? 0), 0)}</span>
          </button>
          <button type="button" onClick={() => setPanel("history")} style={outlineBtn} className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold uppercase hover:opacity-80" title="Peticiones recientes de este navegador">
            <IconHistory size={14} /> Historial
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => setPanel("save")}
        disabled={!api}
        title={loaded ? `Guardar cambios en “${loaded.name}”` : "Guardar en una colección"}
        style={outlineBtn}
        className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold uppercase hover:opacity-80 disabled:opacity-30"
      >
        <IconDeviceFloppy size={14} /> Guardar
      </button>
      {loaded && (
        <span className="min-w-0 max-w-[40%] truncate opacity-60" title={loaded.name}>
          · {loaded.name}
        </span>
      )}
      <button
        type="button"
        onClick={() => setPanel("env")}
        title="Entornos y variables"
        style={usesVars ? { backgroundColor: textTheme, color: theme } : outlineBtn}
        className="ml-auto flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold hover:opacity-80"
      >
        <IconVariable size={14} /> {env?.name ?? "Entorno"}
      </button>
    </div>
  );

  const requestEditor = (
    <div className="grid grid-cols-1 gap-2 justify-center">
      {toolbarRow}

      <div className="flex w-full gap-2 md:gap-4 items-center justify-center">
        <Select value={method} onValueChange={setMethod}>
          <SelectTrigger
            className="w-[100px] md:w-[130px] font-bold font-mono"
            style={{ color: METHOD_COLOR[method] ?? textTheme, border: `1px solid ${textTheme}`, backgroundColor: theme }}
            aria-label="Método HTTP"
          >
            <SelectValue placeholder="Método" />
          </SelectTrigger>
          <SelectContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
            {METHODS.map((m) => (
              <SelectItem key={m} value={m} className="font-mono">
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <input
          type="text"
          value={api}
          style={{ color: textTheme, outline: `1px solid ${textTheme}90`, backgroundColor: theme }}
          onChange={(e) => setApi(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.metaKey && !e.ctrlKey && handleSend()}
          placeholder="{{baseUrl}}/users"
          aria-label="URL de la petición"
          className="w-full font-mono text-sm bg-transparent h-9 p-2 rounded"
        />
      </div>
      {hasVars(api) && (
        <p className="-mt-1 truncate font-mono text-[10px] opacity-60" title={resolvedUrl}>
          → {resolvedUrl}
        </p>
      )}

      {/* HEADERS */}
      <div className="w-full">
        <div className="mb-1 flex items-center justify-between gap-2">
          <label style={{ color: textTheme }} htmlFor="header" className="text-sm font-bold">
            Cabeceras (JSON)
          </label>
          <button type="button" style={{ color: theme, backgroundColor: textTheme }} onClick={() => format(headers, setHeaders, setHeadersError, true)} className={smallBtn}>
            FORMATEAR
          </button>
        </div>
        <textarea
          id="header"
          rows={expanded ? 5 : 2}
          style={{ ...fieldStyle, color: "var(--ft-ink)" }}
          value={headers}
          onChange={(e) => {
            setHeaders(e.target.value);
            validate(e.target.value, setHeadersError);
          }}
          className={`placeholder:opacity-40 ${styles.scrollContainer} p-2 resize-none w-full rounded border font-mono text-sm ${headersError ? "border-ft-danger" : "border-transparent"}`}
          placeholder='{"Authorization": "Bearer {{token}}"}'
        />
        {headersError && <p className="text-ft-danger text-xs font-mono truncate">⚠ {headersError}</p>}
      </div>

      {/* BODY */}
      <div className="w-full">
        <div className="mb-1 flex items-center justify-between gap-2">
          <label style={{ color: textTheme }} htmlFor="body" className="text-sm font-bold">
            Cuerpo (JSON)
          </label>
          <button type="button" style={{ color: theme, backgroundColor: textTheme }} disabled={!hasBody} onClick={() => format(body, setBody, setBodyError, false)} className={smallBtn}>
            FORMATEAR
          </button>
        </div>
        <textarea
          id="body"
          rows={expanded ? 12 : 3}
          value={body}
          style={{ ...fieldStyle, color: "var(--ft-ink)" }}
          onChange={(e) => {
            setBody(e.target.value);
            validate(e.target.value, setBodyError);
          }}
          disabled={!hasBody}
          className={`placeholder:opacity-40 ${styles.scrollContainer} resize-none w-full p-2 rounded border font-mono text-sm disabled:opacity-20 ${bodyError ? "border-ft-danger" : "border-transparent"}`}
          placeholder='{"name": "Diego", "age": 32}'
        />
        {bodyError && <p className="text-ft-danger text-xs font-mono truncate">⚠ {bodyError}</p>}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleSend}
          disabled={loading}
          style={{ color: theme, backgroundColor: textTheme }}
          className="ft-grad flex-1 flex items-center justify-center gap-2 hover:opacity-80 p-2 rounded font-bold disabled:opacity-50"
        >
          {loading && <IconLoader2 size={18} className="animate-spin" />}
          ENVIAR PETICIÓN
          <span className="hidden md:inline font-mono text-[10px] opacity-60">⌘/Ctrl + Enter</span>
        </button>
        {!expanded && (
          <button
            type="button"
            onClick={() => (api ? setPanel("code") : toast.error("Escribe una URL"))}
            title="Generar código: cURL, fetch o axios"
            aria-label="Generar código de la petición"
            style={{ color: textTheme, outline: `1px solid ${textTheme}90`, backgroundColor: theme }}
            className="flex items-center gap-1 px-3 rounded font-bold text-xs hover:opacity-80"
          >
            <IconCode size={18} /> Código
          </button>
        )}
      </div>
    </div>
  );

  /* ---------- Respuesta en la tarjeta (vista compacta) ---------- */
  const compactResponse = (
    <div style={{ border: `1px solid ${textTheme}35` }} className="flex min-h-[150px] flex-1 flex-col overflow-hidden rounded-[4px] bg-black/40">
      <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-2 py-1.5 font-mono text-[11px]">
        <span className="uppercase tracking-widest text-ft-ink/40">Respuesta</span>
        {response && !response.error && <StatusBadges response={response} />}
        {response && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            title="Ver respuesta completa (cuerpo y cabeceras)"
            style={{ color: textTheme }}
            className="ml-auto flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-bold uppercase hover:bg-white/10"
          >
            <IconArrowsMaximize size={13} /> Ampliar
          </button>
        )}
      </div>
      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 font-mono text-xs text-ft-ink/60">
          <IconLoader2 size={16} className="animate-spin" /> Esperando respuesta…
        </div>
      ) : response?.error ? (
        <p className="ft-rise p-3 font-mono text-xs text-ft-danger">⚠ {response.error}</p>
      ) : response ? (
        <pre className={`ft-rise ${styles.scrollContainer} min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all p-2 font-mono text-[11px] text-ft-ink/80`}>
          {bodyText ? (bodyText.length > 20000 ? `${bodyText.slice(0, 20000)}\n… (recortado: pulsa Ampliar)` : bodyText) : <span className="text-ft-ink/30">(cuerpo vacío)</span>}
        </pre>
      ) : (
        <div className="flex flex-1 items-center justify-center p-3 text-center font-mono text-[11px] text-ft-ink/35">
          Envía una petición para ver aquí el estado, el tiempo y el cuerpo de la respuesta
        </div>
      )}
    </div>
  );

  const responseView = (inDialog) => (
    <ResponseView
      response={response}
      loading={loading}
      pinned={pinned}
      onPin={pin}
      onUnpin={() => setPinned(null)}
      codeRequest={codeRequest}
      copy={copy}
      theme={theme}
      textTheme={textTheme}
      inDialog={inDialog}
    />
  );

  const dialogs = (
    <>
      <CollectionsDialog
        open={panel === "collections"}
        onOpenChange={(v) => !v && setPanel(null)}
        collections={apiCollections}
        setCollections={setApiCollections}
        onLoad={loadRequest}
        activeId={loaded?.id}
        theme={theme}
        textTheme={textTheme}
      />
      <SaveRequestDialog
        open={panel === "save"}
        onOpenChange={(v) => !v && setPanel(null)}
        collections={apiCollections}
        setCollections={setApiCollections}
        request={{ method, url: api, headers, body }}
        loaded={loaded}
        onSaved={setLoaded}
        theme={theme}
        textTheme={textTheme}
      />
      <EnvDialog
        open={panel === "env"}
        onOpenChange={(v) => !v && setPanel(null)}
        apiEnv={apiEnv ?? { active: 0, envs: [] }}
        setApiEnv={setApiEnv}
        theme={theme}
        textTheme={textTheme}
      />
      <Dialog open={panel === "history"} onOpenChange={(v) => !v && setPanel(null)}>
        <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="w-[95vw] max-w-lg max-h-[85dvh] flex flex-col gap-3">
          <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
            Historial
          </DialogTitle>
          <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
            Últimas {HISTORY_MAX} peticiones de este navegador · clic para repetirla
          </DialogDescription>
          <HistoryList history={history} setHistory={setHistory} onLoad={loadFromHistory} textTheme={textTheme} />
        </DialogContent>
      </Dialog>
      <Dialog open={panel === "code"} onOpenChange={(v) => !v && setPanel(null)}>
        <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="w-[95vw] max-w-2xl max-h-[85dvh] flex flex-col gap-3">
          <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
            Código de la petición
          </DialogTitle>
          <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
            Listo para pegar en la terminal o en tu proyecto
          </DialogDescription>
          <CodeView request={codeRequest} copy={copy} textTheme={textTheme} theme={theme} />
        </DialogContent>
      </Dialog>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90dvh] bg-black border-white border-2 text-ft-ink flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-center font-black" style={{ color: textTheme }}>
              Respuesta
            </DialogTitle>
            <DialogDescription className="text-center font-mono text-xs text-ft-ink/40 truncate">
              {method} {resolvedUrl}
            </DialogDescription>
          </DialogHeader>
          {responseView(true)}
          <DialogClose style={{ backgroundColor: theme, color: textTheme }} className="flex w-full items-center font-bold h-11 justify-center hover:opacity-80 duration-300 p-2 rounded shrink-0">
            Cerrar
          </DialogClose>
        </DialogContent>
      </Dialog>
    </>
  );

  /* ---------- Vista ampliada: colecciones | petición | respuesta ---------- */
  if (expanded) {
    return (
      <div onKeyDown={onKeyDown} style={{ backgroundColor: `${theme}90`, "--theme": textTheme }} className="grid min-h-0 w-full flex-1 grid-cols-[250px_minmax(0,1fr)_minmax(0,1.1fr)] gap-3 p-3">
        <aside className="flex min-h-0 flex-col gap-2 border-r border-white/10 pr-3">
          <div className="flex gap-1" role="tablist" aria-label="Panel lateral">
            {[
              ["collections", "Colecciones", IconFolders],
              ["history", "Historial", IconHistory],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={side === id}
                onClick={() => setSide(id)}
                style={side === id ? { backgroundColor: textTheme, color: theme } : outlineBtn}
                className="flex flex-1 items-center justify-center gap-1 rounded-[3px] px-2 py-1.5 font-mono text-[11px] font-bold uppercase"
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <div style={{ "--theme": textTheme }} className="flex min-h-0 flex-1 flex-col">
            {side === "collections" ? (
              <CollectionsList collections={apiCollections} setCollections={setApiCollections} onLoad={loadRequest} activeId={loaded?.id} theme={theme} textTheme={textTheme} compact />
            ) : (
              <HistoryList history={history} setHistory={setHistory} onLoad={loadFromHistory} textTheme={textTheme} />
            )}
          </div>
        </aside>
        <section className={`min-h-0 overflow-y-auto pr-1 ${styles.scrollContainer}`}>{requestEditor}</section>
        <section className="flex min-h-0 flex-col">{responseView(false)}</section>
        {dialogs}
      </div>
    );
  }

  return (
    <div onKeyDown={onKeyDown} style={{ backgroundColor: `${theme}90`, "--theme": textTheme }} className={`w-full flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 py-3 px-3 md:px-6 ${styles.scrollContainer}`}>
      {requestEditor}
      {compactResponse}
      {dialogs}
    </div>
  );
}

function StatusBadges({ response }) {
  return (
    <>
      <span className="ft-rise rounded-[3px] px-1.5 py-0.5 font-bold text-black" style={{ backgroundColor: statusColor(response.status) }}>
        {response.status} {response.statusText}
      </span>
      {response.ms !== undefined && <span className="text-ft-ink/60">{response.ms} ms</span>}
      {response.size !== undefined && <span className="text-ft-ink/60">{formatBytes(response.size)}</span>}
    </>
  );
}

/* Respuesta con pestañas: cuerpo, cabeceras, código y comparar */
function ResponseView({ response, loading, pinned, onPin, onUnpin, codeRequest, copy, theme, textTheme, inDialog }) {
  const [tab, setTab] = useState("body");
  const [wrap, setWrap] = useState(true);
  const bodyText = responseText(response);
  const tabs = [
    ["body", "Cuerpo"],
    ["headers", `Cabeceras${response?.headers ? ` (${Object.keys(response.headers).length})` : ""}`],
    ...(inDialog ? [] : [["code", "Código"]]),
    ["compare", pinned ? "Comparar" : "Comparar"],
  ];
  const box = `${styles.scrollContainer} min-h-[200px] flex-1 overflow-auto rounded-[4px] bg-black/50 p-3 text-xs`;

  return (
    <div style={{ "--theme": textTheme }} className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Estado */}
      <div className="flex min-h-7 flex-wrap items-center gap-2 font-mono text-xs">
        {!inDialog && <span className="ft-title text-sm font-bold uppercase">Respuesta</span>}
        {response && !response.error && (
          <>
            <StatusBadges response={response} />
            {response.contentType && <span className="max-w-[200px] truncate text-ft-ink/50">{response.contentType.split(";")[0]}</span>}
          </>
        )}
        {response && !response.error && (
          <button
            type="button"
            onClick={onPin}
            title="Fijar esta respuesta para compararla con la siguiente"
            style={{ color: textTheme, outline: `1px solid ${textTheme}50` }}
            className="ml-auto flex items-center gap-1 rounded-[3px] px-2 py-0.5 font-bold uppercase hover:opacity-80"
          >
            <IconPin size={13} /> Fijar
          </button>
        )}
      </div>

      {/* Pestañas + acciones */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1" role="tablist">
          {tabs.map(([t, label]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              style={tab === t ? { color: textTheme, borderColor: textTheme } : undefined}
              className="border-b-2 border-transparent px-3 py-1 font-mono text-xs uppercase tracking-widest text-ft-ink/50"
            >
              {label}
              {t === "compare" && pinned && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ backgroundColor: textTheme }} />}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {tab === "body" && (
            <button type="button" onClick={() => setWrap((w) => !w)} aria-pressed={wrap} title="Ajustar líneas" aria-label="Ajustar líneas" className={`rounded-[3px] p-1.5 hover:bg-white/10 ${wrap ? "text-ft-ink" : "text-ft-ink/40"}`}>
              <IconTextWrap size={18} />
            </button>
          )}
          {(tab === "body" || tab === "headers") && response && !response.error && (
            <button
              type="button"
              title="Copiar"
              aria-label="Copiar"
              onClick={() => (tab === "body" ? copy(bodyText, "Cuerpo") : copy(JSON.stringify(response.headers ?? {}, null, 2), "Cabeceras"))}
              className="rounded-[3px] p-1.5 text-ft-ink/70 hover:bg-white/10 hover:text-ft-ink"
            >
              <IconCopy size={18} />
            </button>
          )}
        </div>
      </div>

      {tab === "code" ? (
        <CodeView request={codeRequest} copy={copy} textTheme={textTheme} theme={theme} />
      ) : tab === "compare" ? (
        <CompareView pinned={pinned} response={response} onUnpin={onUnpin} textTheme={textTheme} />
      ) : loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 font-mono text-sm text-ft-ink/60">
          <IconLoader2 className="animate-spin" /> Esperando respuesta…
        </div>
      ) : response?.error ? (
        <div className="rounded-[4px] border border-ft-danger/60 bg-ft-danger/10 p-4 font-mono text-sm text-ft-danger">⚠ {response.error}</div>
      ) : !response ? (
        <div className="flex flex-1 items-center justify-center rounded-[4px] bg-black/30 p-3 text-center font-mono text-[11px] text-ft-ink/35">
          Envía una petición (⌘/Ctrl + Enter) para ver aquí el estado, el tiempo y el cuerpo
        </div>
      ) : tab === "body" ? (
        <pre style={{ color: "var(--ft-ink)" }} className={`${box} md:text-sm ${wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"}`}>
          {bodyText || <span className="text-ft-ink/30">(cuerpo vacío)</span>}
        </pre>
      ) : (
        <div className={box}>
          <table className="w-full font-mono text-xs">
            <tbody>
              {Object.entries(response.headers ?? {}).map(([k, v]) => (
                <tr key={k} className="border-b border-white/5 align-top">
                  <td className="py-1 pr-4 whitespace-nowrap" style={{ color: textTheme }}>
                    {k}
                  </td>
                  <td className="py-1 break-all text-ft-ink/70">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CodeView({ request, copy, textTheme, theme }) {
  const [lang, setLang] = useState("curl");
  if (!request) return <p className="py-6 text-center font-mono text-xs opacity-60">Escribe una URL para generar el código.</p>;
  if (request.invalid) return <p className="py-6 text-center font-mono text-xs text-ft-danger">Corrige el JSON de las cabeceras para generar el código.</p>;
  const code = generateCode(request, lang);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Lenguaje">
        {LANGS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={lang === id}
            onClick={() => setLang(id)}
            style={lang === id ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` }}
            className="rounded-[3px] px-3 py-1 font-mono text-xs font-bold"
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => copy(code, lang === "curl" ? "cURL" : `Código ${lang}`)}
          style={{ backgroundColor: textTheme, color: theme }}
          className="ml-auto flex items-center gap-1 rounded-[3px] px-3 py-1 font-mono text-xs font-bold"
        >
          <IconCopy size={14} /> Copiar
        </button>
      </div>
      <pre style={{ "--theme": textTheme }} className={`${styles.scrollContainer} min-h-[160px] flex-1 overflow-auto whitespace-pre rounded-[4px] bg-black/60 p-3 font-mono text-xs text-ft-ink/85`}>
        {code}
      </pre>
    </div>
  );
}

function CompareView({ pinned, response, onUnpin, textTheme }) {
  const lines = useMemo(() => {
    if (!pinned || !response || response.error) return null;
    return diffLines(comparableBody(pinned), comparableBody(response));
  }, [pinned, response]);

  if (!pinned) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[4px] bg-black/30 p-4 text-center font-mono text-[11px] text-ft-ink/50">
        <IconPin size={22} />
        Pulsa <b>Fijar</b> en una respuesta y envía otra petición: aquí verás las diferencias línea a línea.
      </div>
    );
  }
  const added = lines?.filter((l) => l.t === "+").length ?? 0;
  const removed = lines?.filter((l) => l.t === "-").length ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        <span className="text-ft-ink/50">Fijada:</span>
        <span className="rounded-[3px] px-1.5 py-0.5 font-bold text-black" style={{ backgroundColor: statusColor(pinned.status) }}>
          {pinned.status}
        </span>
        <span className="min-w-0 max-w-[45%] truncate text-ft-ink/60" title={pinned.label}>
          {pinned.label}
        </span>
        {lines && (
          <span className="text-ft-ink/60">
            <span className="text-ft-ok">+{added}</span> <span className="text-ft-danger">−{removed}</span>
          </span>
        )}
        <button type="button" onClick={onUnpin} style={{ color: textTheme, outline: `1px solid ${textTheme}50` }} className="ml-auto flex items-center gap-1 rounded-[3px] px-2 py-0.5 font-bold uppercase hover:opacity-80">
          <IconPinnedOff size={13} /> Soltar
        </button>
      </div>
      {!lines ? (
        <p className="flex flex-1 items-center justify-center rounded-[4px] bg-black/30 font-mono text-[11px] text-ft-ink/50">Envía otra petición para compararla con la fijada.</p>
      ) : added + removed === 0 ? (
        <p className="flex flex-1 items-center justify-center rounded-[4px] bg-black/30 font-mono text-xs text-ft-ok">Las dos respuestas tienen el mismo cuerpo ✓</p>
      ) : (
        <div style={{ "--theme": textTheme }} className={`${styles.scrollContainer} min-h-[200px] flex-1 overflow-auto rounded-[4px] bg-black/60 py-2 font-mono text-[11px]`}>
          {lines.map((l, i) => (
            <div key={i} className={`flex whitespace-pre ${l.t === "+" ? "bg-ft-ok/15 text-ft-ok" : l.t === "-" ? "bg-ft-danger/15 text-ft-danger" : "text-ft-ink/55"}`}>
              <span className="w-9 shrink-0 select-none pr-1 text-right opacity-40">{l.a ?? ""}</span>
              <span className="w-9 shrink-0 select-none pr-1 text-right opacity-40">{l.b ?? ""}</span>
              <span className="w-4 shrink-0 select-none text-center">{l.t}</span>
              <span className="pr-3">{l.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HistoryList({ history, setHistory, onLoad, textTheme }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const items = history.filter((h) => !q || `${h.method} ${h.url}`.toLowerCase().includes(q));
  const clear = () => {
    if (!history.length || !window.confirm("¿Borrar todo el historial de este navegador?")) return;
    setHistory([]);
    saveHistory([]);
  };
  const remove = (id) =>
    setHistory((list) => {
      const next = list.filter((h) => h.id !== id);
      saveHistory(next);
      return next;
    });
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex gap-1">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar en el historial…"
          aria-label="Buscar en el historial"
          style={{ color: textTheme, outline: `1px solid ${textTheme}60` }}
          className="h-8 min-w-0 flex-1 rounded bg-black/40 px-2 font-mono text-xs placeholder:opacity-40"
        />
        <button type="button" onClick={clear} disabled={!history.length} title="Borrar el historial" aria-label="Borrar el historial" className="rounded px-2 opacity-60 hover:opacity-100 disabled:opacity-20">
          <IconTrash size={16} />
        </button>
      </div>
      <div style={{ "--theme": textTheme }} className={`flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto ${styles.scrollContainer}`}>
        {!items.length && <p className="py-6 text-center font-mono text-xs opacity-60">{history.length ? "Nada coincide con la búsqueda." : "Aún no has enviado peticiones."}</p>}
        {items.map((h) => (
          <div key={h.id} className="group flex items-center gap-2 rounded-[3px] bg-black/40 pl-2 hover:bg-black/60">
            <button type="button" onClick={() => onLoad(h)} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left" title={h.url}>
              <span className="w-11 shrink-0 font-mono text-[10px] font-bold" style={{ color: METHOD_COLOR[h.method] ?? textTheme }}>
                {h.method}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-[11px]">{h.url.replace(/^https?:\/\//, "")}</span>
                <span className="flex gap-2 font-mono text-[10px] opacity-50">
                  <span style={{ color: h.error ? "#f87171" : h.status ? statusColor(h.status) : undefined }}>{h.error ? "error" : h.status ?? "—"}</span>
                  {h.ms != null && <span>{h.ms} ms</span>}
                  <span>{timeAgo(h.at)}</span>
                </span>
              </span>
            </button>
            <button type="button" aria-label="Quitar del historial" onClick={() => remove(h.id)} className="px-2 opacity-0 transition-opacity group-hover:opacity-60 hover:!opacity-100 focus:opacity-100">
              <IconTrash size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
