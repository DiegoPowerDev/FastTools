"use client";
// Colecciones de peticiones guardadas y entornos con variables {{nombre}}
// para el probador de API (mini-Postman).
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { IconFolder, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import styles from "../style.module.css";

export const METHOD_COLOR = {
  GET: "#4ade80",
  POST: "#facc15",
  PUT: "#60a5fa",
  PATCH: "#c084fc",
  DELETE: "#f87171",
  HEAD: "#94a3b8",
};

const VAR_RE = /\{\{\s*([\w.-]+)\s*\}\}/g;

// Sustituye {{variable}} por su valor. Devuelve el texto y las que faltan.
export function applyEnv(text, vars = []) {
  const map = new Map(vars.filter((v) => v.key).map((v) => [v.key.trim(), v.value ?? ""]));
  const missing = new Set();
  const out = String(text ?? "").replace(VAR_RE, (all, name) => {
    if (map.has(name)) return map.get(name);
    missing.add(name);
    return all;
  });
  return { text: out, missing: [...missing] };
}
export const hasVars = (text) => /\{\{\s*[\w.-]+\s*\}\}/.test(String(text ?? ""));

const shell = (theme, textTheme) => ({
  style: { color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` },
});
const fieldStyle = (theme, textTheme) => ({
  color: textTheme,
  outline: `1px solid ${textTheme}60`,
  backgroundColor: theme,
});
const chip = (active, theme, textTheme) =>
  active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };

/* ---------------- Colecciones ---------------- */
export function CollectionsDialog({ open, onOpenChange, collections, setCollections, onLoad, activeId, theme, textTheme }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...shell(theme, textTheme)} className="w-[95vw] max-w-lg max-h-[85dvh] flex flex-col gap-3">
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          Colecciones
        </DialogTitle>
        <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
          Peticiones guardadas · clic para cargarla
        </DialogDescription>
        <CollectionsList
          collections={collections}
          setCollections={setCollections}
          onLoad={(r, c) => {
            onLoad(r, c);
            onOpenChange(false);
          }}
          activeId={activeId}
          theme={theme}
          textTheme={textTheme}
        />
      </DialogContent>
    </Dialog>
  );
}

// Lista de colecciones (buscar, cargar, renombrar, borrar, crear). Se usa en
// el diálogo y en la barra lateral de la vista ampliada.
export function CollectionsList({ collections, setCollections, onLoad, activeId, theme, textTheme, compact = false }) {
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const q = query.trim().toLowerCase();

  const addCollection = () => {
    const name = newName.trim();
    if (!name) return;
    setCollections((list) => [...list, { id: crypto.randomUUID(), name, requests: [] }]);
    setNewName("");
  };
  const rename = (id, name) =>
    setCollections((list) => list.map((c) => (c.id === id ? { ...c, name } : c)));
  const removeCollection = (c) => {
    if (c.requests.length && !window.confirm(`¿Eliminar “${c.name}” y sus ${c.requests.length} peticiones?`)) return;
    setCollections((list) => list.filter((x) => x.id !== c.id));
  };
  const removeRequest = (cid, rid) =>
    setCollections((list) =>
      list.map((c) => (c.id === cid ? { ...c, requests: c.requests.filter((r) => r.id !== rid) } : c))
    );

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${compact ? "gap-2" : "gap-3"}`}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre o URL…"
          aria-label="Buscar peticiones"
          style={fieldStyle(theme, textTheme)}
          className="h-8 rounded px-2 font-mono text-xs placeholder:opacity-40"
        />
        <div style={{ "--theme": textTheme }} className={`flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 ${styles.scrollContainer}`}>
          {collections.length === 0 && (
            <p className="py-6 text-center font-mono text-xs opacity-60">
              Aún no hay colecciones. Crea una abajo o usa “Guardar” en el probador.
            </p>
          )}
          {collections.map((c) => {
            const reqs = c.requests.filter(
              (r) => !q || `${r.name} ${r.url}`.toLowerCase().includes(q)
            );
            if (q && !reqs.length) return null;
            return (
              <div key={c.id} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <IconFolder size={16} className="opacity-70" />
                  <input
                    defaultValue={c.name}
                    aria-label="Nombre de la colección"
                    onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && rename(c.id, e.target.value.trim())}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    className="flex-1 bg-transparent font-bold uppercase outline-none"
                  />
                  <span className="font-mono text-[10px] opacity-50">{c.requests.length}</span>
                  <button type="button" aria-label={`Eliminar colección ${c.name}`} onClick={() => removeCollection(c)} className="opacity-50 hover:opacity-100">
                    <IconTrash size={16} />
                  </button>
                </div>
                {reqs.map((r) => (
                  <div
                    key={r.id}
                    style={r.id === activeId ? { outline: `1px solid ${textTheme}` } : undefined}
                    className="group flex items-center gap-2 rounded-[3px] bg-black/40 pl-2 hover:bg-black/60"
                  >
                    <button
                      type="button"
                      onClick={() => onLoad(r, c)}
                      className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left"
                    >
                      <span className="w-12 shrink-0 font-mono text-[10px] font-bold" style={{ color: METHOD_COLOR[r.method] ?? textTheme }}>
                        {r.method}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{r.name || r.url}</span>
                        <span className="block truncate font-mono text-[10px] opacity-50">{r.url}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar petición ${r.name}`}
                      onClick={() => removeRequest(c.id, r.id)}
                      className="px-2 opacity-0 transition-opacity group-hover:opacity-60 hover:!opacity-100 focus:opacity-100"
                    >
                      <IconX size={14} />
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addCollection()}
            maxLength={60}
            placeholder="Nueva colección"
            aria-label="Nombre de la nueva colección"
            style={fieldStyle(theme, textTheme)}
            className="h-9 min-w-0 flex-1 rounded px-2 text-sm placeholder:opacity-40"
          />
          <button
            type="button"
            onClick={addCollection}
            aria-label="Crear colección"
            disabled={!newName.trim()}
            style={{ color: theme, backgroundColor: textTheme }}
            className="flex items-center gap-1 rounded px-3 font-bold disabled:opacity-40"
          >
            <IconPlus size={16} /> {compact ? "" : "Crear"}
          </button>
        </div>
    </div>
  );
}

/* ---------------- Guardar petición ---------------- */
export function SaveRequestDialog({ open, onOpenChange, collections, setCollections, request, loaded, onSaved, theme, textTheme }) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [newCol, setNewCol] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(loaded?.name || "");
    setTarget(loaded?.collectionId || collections[0]?.id || "__new");
    setNewCol(collections.length ? "" : "Mi API");
  }, [open, loaded, collections]);

  const save = (asNew) => {
    const n = name.trim() || `${request.method} ${request.url}`.slice(0, 80);
    const entry = { ...request, name: n };
    let colId = target;
    let next = collections;
    if (target === "__new") {
      const cname = newCol.trim();
      if (!cname) return toast.error("Ponle nombre a la colección");
      colId = crypto.randomUUID();
      next = [...next, { id: colId, name: cname, requests: [] }];
    }
    const updating = !asNew && loaded && loaded.collectionId === colId;
    const id = updating ? loaded.id : crypto.randomUUID();
    next = next.map((c) =>
      c.id !== colId
        ? c
        : {
            ...c,
            requests: updating
              ? c.requests.map((r) => (r.id === id ? { ...entry, id } : r))
              : [...c.requests, { ...entry, id }],
          }
    );
    setCollections(next);
    onSaved({ id, name: n, collectionId: colId });
    toast.success(updating ? "Petición actualizada" : "Petición guardada");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...shell(theme, textTheme)} className="w-[95vw] max-w-md flex flex-col gap-3">
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          Guardar petición
        </DialogTitle>
        <DialogDescription className="truncate text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
          {request.method} {request.url}
        </DialogDescription>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Nombre
          <input
            autoFocus
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save(false)}
            placeholder="Listar usuarios"
            style={fieldStyle(theme, textTheme)}
            className="h-9 rounded px-2 font-normal placeholder:opacity-40"
          />
        </label>
        <div className="flex flex-col gap-1 text-sm font-bold">
          Colección
          <div className="flex flex-wrap gap-1">
            {collections.map((c) => (
              <button key={c.id} type="button" onClick={() => setTarget(c.id)} style={chip(target === c.id, theme, textTheme)} className="rounded-[3px] px-2 py-1 font-mono text-xs">
                {c.name}
              </button>
            ))}
            <button type="button" onClick={() => setTarget("__new")} style={chip(target === "__new", theme, textTheme)} className="rounded-[3px] px-2 py-1 font-mono text-xs">
              + Nueva
            </button>
          </div>
          {target === "__new" && (
            <input
              value={newCol}
              maxLength={60}
              onChange={(e) => setNewCol(e.target.value)}
              placeholder="Nombre de la colección"
              aria-label="Nombre de la colección nueva"
              style={fieldStyle(theme, textTheme)}
              className="h-9 rounded px-2 font-normal placeholder:opacity-40"
            />
          )}
        </div>
        <div className="flex gap-2">
          {loaded && (
            <button type="button" onClick={() => save(true)} style={{ color: textTheme, outline: `1px solid ${textTheme}60` }} className="flex-1 rounded p-2 font-bold">
              Guardar como nueva
            </button>
          )}
          <button type="button" onClick={() => save(false)} style={{ color: theme, backgroundColor: textTheme }} className="flex-1 rounded p-2 font-bold">
            {loaded && loaded.collectionId === target ? "Actualizar" : "Guardar"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Entornos ---------------- */
export function EnvDialog({ open, onOpenChange, apiEnv, setApiEnv, theme, textTheme }) {
  const envs = apiEnv?.envs ?? [];
  const [sel, setSel] = useState(apiEnv?.active ?? 0);
  useEffect(() => {
    if (open) setSel(Math.min(apiEnv?.active ?? 0, Math.max(0, envs.length - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const env = envs[sel];

  const update = (fn) =>
    setApiEnv((cur) => {
      const list = [...(cur?.envs ?? [])];
      list[sel] = fn(list[sel]);
      return { ...cur, envs: list };
    });
  const setVar = (i, patch) => update((e) => ({ ...e, vars: e.vars.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  const addVar = () => update((e) => ({ ...e, vars: [...e.vars, { key: "", value: "" }] }));
  const delVar = (i) => update((e) => ({ ...e, vars: e.vars.filter((_, j) => j !== i) }));
  const addEnv = () => {
    setApiEnv((cur) => ({
      ...cur,
      envs: [
        ...(cur?.envs ?? []),
        { name: `Entorno ${(cur?.envs?.length ?? 0) + 1}`, vars: (env?.vars ?? []).map((v) => ({ key: v.key, value: "" })) },
      ],
    }));
    setSel(envs.length);
  };
  const delEnv = () => {
    if (envs.length <= 1) return toast.error("Debe quedar al menos un entorno");
    if (!window.confirm(`¿Eliminar el entorno “${env.name}”?`)) return;
    setApiEnv((cur) => {
      const list = cur.envs.filter((_, j) => j !== sel);
      return { active: Math.min(cur.active >= sel ? Math.max(0, cur.active - 1) : cur.active, list.length - 1), envs: list };
    });
    setSel(0);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...shell(theme, textTheme)} className="w-[95vw] max-w-lg max-h-[85dvh] flex flex-col gap-3">
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          Entornos y variables
        </DialogTitle>
        <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
          Usa {"{{nombre}}"} en la URL, cabeceras o cuerpo
        </DialogDescription>
        <div className="flex flex-wrap items-center gap-1">
          {envs.map((e, i) => (
            <button key={i} type="button" onClick={() => setSel(i)} style={chip(sel === i, theme, textTheme)} className="rounded-[3px] px-2 py-1 font-mono text-xs font-bold">
              {e.name}
              {apiEnv.active === i && " ●"}
            </button>
          ))}
          <button type="button" onClick={addEnv} aria-label="Nuevo entorno" style={{ color: textTheme }} className="rounded-[3px] px-1.5 py-1 opacity-70 hover:opacity-100">
            <IconPlus size={16} />
          </button>
        </div>
        {env && (
          <>
            <div className="flex items-center gap-2">
              <input
                value={env.name}
                maxLength={40}
                onChange={(e) => update((x) => ({ ...x, name: e.target.value }))}
                aria-label="Nombre del entorno"
                style={fieldStyle(theme, textTheme)}
                className="h-8 flex-1 rounded px-2 text-sm font-bold"
              />
              <button
                type="button"
                onClick={() => setApiEnv((cur) => ({ ...cur, active: sel }))}
                disabled={apiEnv.active === sel}
                style={{ color: theme, backgroundColor: textTheme }}
                className="h-8 rounded px-2 text-xs font-bold disabled:opacity-40"
              >
                {apiEnv.active === sel ? "Activo" : "Usar este"}
              </button>
              <button type="button" onClick={delEnv} aria-label="Eliminar entorno" className="opacity-60 hover:opacity-100">
                <IconTrash size={18} />
              </button>
            </div>
            <div style={{ "--theme": textTheme }} className={`flex-1 min-h-0 overflow-y-auto flex flex-col gap-1 ${styles.scrollContainer}`}>
              {env.vars.map((v, i) => (
                <div key={i} className="flex items-center gap-1">
                  <input
                    value={v.key}
                    onChange={(e) => setVar(i, { key: e.target.value.replace(/[^\w.-]/g, "") })}
                    placeholder="nombre"
                    aria-label="Nombre de la variable"
                    style={fieldStyle(theme, textTheme)}
                    className="h-8 w-1/3 rounded px-2 font-mono text-xs placeholder:opacity-40"
                  />
                  <input
                    value={v.value}
                    onChange={(e) => setVar(i, { value: e.target.value })}
                    placeholder="valor"
                    aria-label={`Valor de ${v.key || "la variable"}`}
                    type={/token|secret|key|pass/i.test(v.key) ? "password" : "text"}
                    style={fieldStyle(theme, textTheme)}
                    className="h-8 flex-1 rounded px-2 font-mono text-xs placeholder:opacity-40"
                  />
                  <button type="button" onClick={() => delVar(i)} aria-label="Quitar variable" className="px-1 opacity-60 hover:opacity-100">
                    <IconX size={14} />
                  </button>
                </div>
              ))}
              <button type="button" onClick={addVar} style={{ color: textTheme, outline: `1px dashed ${textTheme}50` }} className="mt-1 rounded py-1 font-mono text-xs opacity-80 hover:opacity-100">
                + Variable
              </button>
            </div>
            <p className="font-mono text-[10px] opacity-50">
              Los valores se guardan en tus datos de FastTools. No compartas copias de seguridad con tokens reales.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
