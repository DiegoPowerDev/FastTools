import { useState } from "react";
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
  IconTerminal2,
  IconTextWrap,
  IconLoader2,
  IconFolders,
  IconDeviceFloppy,
  IconVariable,
  IconArrowsMaximize,
} from "@tabler/icons-react";
import {
  CollectionsDialog,
  EnvDialog,
  SaveRequestDialog,
  applyEnv,
  hasVars,
} from "./ApiCollections";

const METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"];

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

const shellQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

export default function Rest({
  theme,
  textTheme,
  api,
  setApi,
  apiCollections = [],
  setApiCollections,
  apiEnv,
  setApiEnv,
}) {
  const [method, setMethod] = useState("GET");
  const [headers, setHeaders] = useState("");
  const [body, setBody] = useState("");
  const [headersError, setHeadersError] = useState(null);
  const [bodyError, setBodyError] = useState(null);
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [wrap, setWrap] = useState(true);
  const [tab, setTab] = useState("body");
  const [panel, setPanel] = useState(null); // "collections" | "save" | "env"
  const [loaded, setLoaded] = useState(null); // { id, name, collectionId }

  const envs = apiEnv?.envs ?? [];
  const env = envs[apiEnv?.active ?? 0] ?? envs[0];
  const vars = env?.vars ?? [];
  const usesVars = hasVars(api) || hasVars(headers) || hasVars(body);
  const resolvedUrl = applyEnv(api, vars).text;

  // Sustituye {{variables}} del entorno activo; avisa de las que faltan
  const resolve = () => {
    const u = applyEnv(api, vars);
    const h = applyEnv(headers, vars);
    const b = applyEnv(body, vars);
    const missing = [...new Set([...u.missing, ...h.missing, ...(hasBody ? b.missing : [])])];
    if (missing.length) {
      toast.error(`Variables sin definir en “${env?.name ?? "el entorno"}”: ${missing.join(", ")}`);
      return null;
    }
    return { url: u.text, headers: h.text, body: b.text };
  };

  const loadRequest = (r, c) => {
    setMethod(r.method || "GET");
    setApi(r.url || "");
    setHeaders(r.headers || "");
    setBody(r.body || "");
    setHeadersError(null);
    setBodyError(null);
    setLoaded({ id: r.id, name: r.name, collectionId: c.id });
    toast.success(`Cargada: ${r.name || r.url}`);
  };

  const hasBody = method !== "GET" && method !== "HEAD";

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

    // La respuesta se ve en la propia tarjeta; "Ampliar" abre el detalle
    setLoading(true);
    setResponse(null);
    setTab("body");
    try {
      const res = await fetch("/api/proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: r.url, method, headers: h, body: b }),
      });
      setResponse(await res.json());
    } catch (err) {
      setResponse({ error: err.message });
    } finally {
      setLoading(false);
    }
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

  const copyCurl = () => {
    if (!api) return toast.error("Escribe una URL");
    const r = resolve();
    if (!r) return;
    let h = {};
    try {
      h = parsedHeaders(r.headers);
    } catch {
      return toast.error("Primero corrige el JSON de las cabeceras");
    }
    const parts = [`curl -X ${method} ${shellQuote(r.url)}`];
    for (const [k, v] of Object.entries(h)) parts.push(`-H ${shellQuote(`${k}: ${v}`)}`);
    if (hasBody && r.body.trim()) {
      if (!Object.keys(h).some((k) => k.toLowerCase() === "content-type"))
        parts.push(`-H 'Content-Type: application/json'`);
      let compact = r.body.trim();
      try {
        compact = JSON.stringify(JSON.parse(compact));
      } catch {}
      parts.push(`-d ${shellQuote(compact)}`);
    }
    copy(parts.join(" \\\n  "), "cURL");
  };

  const bodyText =
    response && !response.error
      ? typeof response.data === "string"
        ? response.data
        : JSON.stringify(response.data, null, 2)
      : "";

  const fieldStyle = {
    color: textTheme,
    "--theme": textTheme,
    backgroundColor: theme,
    outline: `1px solid ${textTheme}90`,
  };

  const smallBtn = "text-xs font-bold px-2 py-1 rounded-[3px] hover:opacity-80 disabled:opacity-20";

  return (
    <div
      onKeyDown={onKeyDown}
      style={{ backgroundColor: `${theme}90`, "--theme": textTheme }}
      className={`w-full flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 py-3 px-3 md:px-6 ${styles.scrollContainer}`}
    >
      <div className="grid grid-cols-1 gap-2 justify-center">
        {/* Colecciones y entorno */}
        <div className="flex items-center gap-1 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setPanel("collections")}
            style={{ color: textTheme, outline: `1px solid ${textTheme}50` }}
            className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold uppercase hover:opacity-80"
          >
            <IconFolders size={14} /> Colecciones
            <span className="opacity-60">{apiCollections.reduce((n, c) => n + (c.requests?.length ?? 0), 0)}</span>
          </button>
          <button
            type="button"
            onClick={() => setPanel("save")}
            disabled={!api}
            title={loaded ? `Guardar cambios en “${loaded.name}”` : "Guardar en una colección"}
            style={{ color: textTheme, outline: `1px solid ${textTheme}50` }}
            className="flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold uppercase hover:opacity-80 disabled:opacity-30"
          >
            <IconDeviceFloppy size={14} /> Guardar
          </button>
          {loaded && (
            <span className="min-w-0 truncate opacity-60" title={loaded.name}>
              · {loaded.name}
            </span>
          )}
          <button
            type="button"
            onClick={() => setPanel("env")}
            title="Entornos y variables"
            style={usesVars ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}50` }}
            className="ml-auto flex items-center gap-1 rounded-[3px] px-2 py-1 font-bold hover:opacity-80"
          >
            <IconVariable size={14} /> {env?.name ?? "Entorno"}
          </button>
        </div>

        <div className="flex w-full gap-2 md:gap-4 items-center justify-center">
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger
              className="w-[100px] md:w-[130px] font-bold font-mono"
              style={{ color: textTheme, border: `1px solid ${textTheme}`, backgroundColor: theme }}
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
            <button
              type="button"
              style={{ color: theme, backgroundColor: textTheme }}
              onClick={() => format(headers, setHeaders, setHeadersError, true)}
              className={smallBtn}
            >
              FORMATEAR
            </button>
          </div>
          <textarea
            id="header"
            rows={2}
            style={fieldStyle}
            value={headers}
            onChange={(e) => {
              setHeaders(e.target.value);
              validate(e.target.value, setHeadersError);
            }}
            className={`placeholder:opacity-40 ${styles.scrollContainer} p-2 resize-none w-full rounded border font-mono text-sm ${
              headersError ? "border-red-500" : "border-transparent"
            }`}
            placeholder='{"Authorization": "Bearer {{token}}"}'
          />
          {headersError && <p className="text-red-400 text-xs font-mono truncate">⚠ {headersError}</p>}
        </div>

        {/* BODY */}
        <div className="w-full">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label style={{ color: textTheme }} htmlFor="body" className="text-sm font-bold">
              Cuerpo (JSON)
            </label>
            <button
              type="button"
              style={{ color: theme, backgroundColor: textTheme }}
              disabled={!hasBody}
              onClick={() => format(body, setBody, setBodyError, false)}
              className={smallBtn}
            >
              FORMATEAR
            </button>
          </div>
          <textarea
            id="body"
            rows={3}
            value={body}
            style={fieldStyle}
            onChange={(e) => {
              setBody(e.target.value);
              validate(e.target.value, setBodyError);
            }}
            disabled={!hasBody}
            className={`placeholder:opacity-40 ${styles.scrollContainer} resize-none w-full p-2 rounded border font-mono text-sm disabled:opacity-20 ${
              bodyError ? "border-red-500" : "border-transparent"
            }`}
            placeholder='{"name": "Diego", "age": 32}'
          />
          {bodyError && <p className="text-red-400 text-xs font-mono truncate">⚠ {bodyError}</p>}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSend}
            disabled={loading}
            style={{ color: theme, backgroundColor: textTheme }}
            className="flex-1 flex items-center justify-center gap-2 hover:opacity-80 p-2 rounded font-bold disabled:opacity-50"
          >
            {loading && <IconLoader2 size={18} className="animate-spin" />}
            ENVIAR PETICIÓN
            <span className="hidden md:inline font-mono text-[10px] opacity-60">⌘/Ctrl + Enter</span>
          </button>
          <button
            type="button"
            onClick={copyCurl}
            title="Copiar como cURL"
            aria-label="Copiar como cURL"
            style={{ color: textTheme, outline: `1px solid ${textTheme}90`, backgroundColor: theme }}
            className="flex items-center gap-1 px-3 rounded font-bold text-xs hover:opacity-80"
          >
            <IconTerminal2 size={18} /> cURL
          </button>
        </div>
      </div>

      {/* Respuesta en la tarjeta */}
      <div
        style={{ border: `1px solid ${textTheme}35` }}
        className="flex min-h-[150px] flex-1 flex-col overflow-hidden rounded-[4px] bg-black/40"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-2 py-1.5 font-mono text-[11px]">
          <span className="uppercase tracking-widest text-white/40">Respuesta</span>
          {response && !response.error && (
            <>
              <span className="ft-rise rounded-[3px] px-1.5 py-0.5 font-bold text-black" style={{ backgroundColor: statusColor(response.status) }}>
                {response.status} {response.statusText}
              </span>
              {response.ms !== undefined && <span className="text-white/60">{response.ms} ms</span>}
              {response.size !== undefined && <span className="text-white/60">{formatBytes(response.size)}</span>}
            </>
          )}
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
          <div className="flex flex-1 items-center justify-center gap-2 font-mono text-xs text-white/60">
            <IconLoader2 size={16} className="animate-spin" /> Esperando respuesta…
          </div>
        ) : response?.error ? (
          <p className="ft-rise p-3 font-mono text-xs text-red-300">⚠ {response.error}</p>
        ) : response ? (
          <pre className={`ft-rise ${styles.scrollContainer} min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all p-2 font-mono text-[11px] text-white/80`}>
            {bodyText ? (bodyText.length > 20000 ? `${bodyText.slice(0, 20000)}\n… (recortado: pulsa Ampliar)` : bodyText) : <span className="text-white/30">(cuerpo vacío)</span>}
          </pre>
        ) : (
          <div className="flex flex-1 items-center justify-center p-3 text-center font-mono text-[11px] text-white/35">
            Envía una petición para ver aquí el estado, el tiempo y el cuerpo de la respuesta
          </div>
        )}
      </div>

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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90dvh] bg-black border-white border-2 text-white flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-center font-black" style={{ color: textTheme }}>
              Respuesta
            </DialogTitle>
            <DialogDescription className="text-center font-mono text-xs text-white/40 truncate">
              {method} {resolvedUrl}
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="flex h-60 items-center justify-center gap-2 font-mono text-sm text-white/60">
              <IconLoader2 className="animate-spin" /> Esperando respuesta…
            </div>
          ) : response?.error ? (
            <div className="rounded-[4px] border border-red-500/50 bg-red-950/40 p-4 font-mono text-sm text-red-300">
              ⚠ {response.error}
            </div>
          ) : response ? (
            <>
              {/* Barra de estado */}
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span
                  className="rounded-[3px] px-2 py-1 font-bold text-black"
                  style={{ backgroundColor: statusColor(response.status) }}
                >
                  {response.status} {response.statusText}
                </span>
                {response.ms !== undefined && (
                  <span className="rounded-[3px] border border-white/15 px-2 py-1 text-white/70">{response.ms} ms</span>
                )}
                {response.size !== undefined && (
                  <span className="rounded-[3px] border border-white/15 px-2 py-1 text-white/70">
                    {formatBytes(response.size)}
                  </span>
                )}
                {response.contentType && (
                  <span className="truncate rounded-[3px] border border-white/15 px-2 py-1 text-white/50 max-w-[220px]">
                    {response.contentType.split(";")[0]}
                  </span>
                )}
              </div>

              {/* Pestañas + acciones */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1" role="tablist">
                  {["body", "headers"].map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      aria-selected={tab === t}
                      onClick={() => setTab(t)}
                      style={tab === t ? { color: textTheme, borderColor: textTheme } : undefined}
                      className="border-b-2 border-transparent px-3 py-1 font-mono text-xs uppercase tracking-widest text-white/50"
                    >
                      {t === "body" ? "cuerpo" : "cabeceras"}
                      {t === "headers" && response.headers ? ` (${Object.keys(response.headers).length})` : ""}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  {tab === "body" && (
                    <button
                      type="button"
                      onClick={() => setWrap((w) => !w)}
                      aria-pressed={wrap}
                      title="Ajustar líneas"
                      className={`rounded-[3px] p-1.5 hover:bg-white/10 ${wrap ? "text-white" : "text-white/40"}`}
                    >
                      <IconTextWrap size={18} />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Copiar"
                    onClick={() =>
                      tab === "body"
                        ? copy(bodyText, "Cuerpo")
                        : copy(JSON.stringify(response.headers ?? {}, null, 2), "Cabeceras")
                    }
                    className="rounded-[3px] p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
                  >
                    <IconCopy size={18} />
                  </button>
                </div>
              </div>

              {tab === "body" ? (
                <pre
                  style={{ "--theme": textTheme, color: textTheme }}
                  className={`${styles.scrollContainer} min-h-[200px] flex-1 overflow-auto rounded-[4px] bg-white/[0.03] p-3 text-xs md:text-sm ${
                    wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
                  }`}
                >
                  {bodyText || <span className="text-white/30">(cuerpo vacío)</span>}
                </pre>
              ) : (
                <div className={`${styles.scrollContainer} min-h-[200px] flex-1 overflow-auto rounded-[4px] bg-white/[0.03] p-3`}>
                  <table className="w-full font-mono text-xs">
                    <tbody>
                      {Object.entries(response.headers ?? {}).map(([k, v]) => (
                        <tr key={k} className="border-b border-white/5 align-top">
                          <td className="py-1 pr-4 whitespace-nowrap" style={{ color: textTheme }}>
                            {k}
                          </td>
                          <td className="py-1 break-all text-white/70">{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}

          <DialogClose
            style={{ backgroundColor: theme, color: textTheme }}
            className="flex w-full items-center font-bold h-11 justify-center hover:opacity-80 duration-300 p-2 rounded shrink-0"
          >
            Cerrar
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}
