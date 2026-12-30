"use client";
// Baúl de contraseñas (solo cuentas). Todo se cifra en el navegador con la
// contraseña maestra antes de guardarse: en Firestore solo hay texto cifrado.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useShallow } from "zustand/react/shallow";
import {
  ArrowSquareOutIcon,
  ChatTextIcon,
  CopyIcon,
  DiceFiveIcon,
  EyeIcon,
  EyeSlashIcon,
  KeyIcon,
  LockIcon,
  LockOpenIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  ShieldCheckIcon,
  TrashIcon,
  VaultIcon,
} from "@phosphor-icons/react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "../ui/button";
import { useFireStore } from "@/store/fireStore";
import { decryptVault, deriveKey, encryptVault, isVaultBlob, newSalt, strength } from "@/lib/vaultCrypto";
import PasswordGenerator from "./PasswordGenerator";
import styles from "../style.module.css";

const AUTO_LOCK_MS = 5 * 60 * 1000;
const CLIPBOARD_CLEAR_MS = 30 * 1000;
const MASK = "••••••••••";

// La clave vive solo en memoria de esta pestaña (nunca en disco).
// Así el baúl no se bloquea al ocultar y volver a mostrar la herramienta.
let session = null; // { key, salt, iter, lastUse }

const uid8 = () => crypto.randomUUID();
const hostOf = (u) => {
  try {
    return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

// URL navegable: sin esquema se asume https (evita esquemas como javascript:)
const hrefOf = (u) => {
  const v = String(u || "").trim();
  if (!v || !hostOf(v)) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
};
// Icono del sitio (mismo servicio que la herramienta Enlaces)
const faviconOf = (u) => {
  const h = hostOf(u);
  return h ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64` : "";
};

const remainingMs = () =>
  session ? Math.max(0, AUTO_LOCK_MS - (Date.now() - session.lastUse)) : 0;

// Cuenta atrás del bloqueo automático: círculo que se va vaciando + m:ss.
// Componente pequeño y aislado: solo él se actualiza cada segundo.
function LockCountdown({ onExpire }) {
  const [left, setLeft] = useState(remainingMs);
  useEffect(() => {
    const id = setInterval(() => {
      const r = remainingMs();
      setLeft(r);
      if (r <= 0) onExpire();
    }, 1000);
    return () => clearInterval(id);
  }, [onExpire]);
  const R = 8;
  const C = 2 * Math.PI * R;
  const frac = left / AUTO_LOCK_MS;
  const secs = Math.ceil(left / 1000);
  const label = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <span
      role="timer"
      aria-label={`Se bloquea en ${label} sin uso`}
      title="Se bloquea por inactividad; cualquier clic o tecla en el baúl reinicia el tiempo"
      className={`flex items-center gap-1 font-mono text-[11px] tabular-nums ${secs <= 60 ? "font-bold" : "opacity-80"}`}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" className="-rotate-90" aria-hidden>
        <circle cx="10" cy="10" r={R} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
        <circle
          cx="10"
          cy="10"
          r={R}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
          style={{ transition: "stroke-dashoffset 1s linear" }}
        />
      </svg>
      {label}
    </span>
  );
}

// Icono de la contraseña: favicon del sitio (o la inicial si no hay/falla)
function SiteIcon({ item }) {
  const [failed, setFailed] = useState(false);
  const src = faviconOf(item.url);
  const letter = (item.name || hostOf(item.url) || "?")[0].toUpperCase();
  return (
    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-white/10 font-bold">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={20} height={20} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-5 w-5" />
      ) : (
        letter
      )}
      {item.note && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[color:var(--ft-text)]" aria-hidden />}
    </span>
  );
}

// Copia y, a los 30 s, borra el portapapeles si sigue teniendo ese valor
async function copySecret(value, label) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copiado · se borrará en 30 s`, { id: "vault-copy" });
    setTimeout(async () => {
      try {
        if ((await navigator.clipboard.readText()) === value) await navigator.clipboard.writeText("");
      } catch {
        // Sin permiso de lectura: no se toca el portapapeles
      }
    }, CLIPBOARD_CLEAR_MS);
  } catch {
    toast.error("No se pudo copiar");
  }
}

function parseCodes(text) {
  return String(text || "")
    .split(/[\n,;]+/)
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 100);
}

export default function PasswordVault({ theme, textTheme }) {
  const { vault, setVault } = useFireStore(useShallow((s) => ({ vault: s.vault, setVault: s.setVault })));
  const hasVault = isVaultBlob(vault);
  const [content, setContent] = useState(null); // null = bloqueado
  const [tab, setTab] = useState("passwords");
  const [query, setQuery] = useState("");
  const [revealed, setRevealed] = useState(() => new Set());
  const [editing, setEditing] = useState(null); // { kind, item }
  const [toDelete, setToDelete] = useState(null); // { kind, item }
  const [changeOpen, setChangeOpen] = useState(false);
  const [genOpen, setGenOpen] = useState(false); // generador suelto
  const [noteOf, setNoteOf] = useState(null); // contraseña cuya nota se muestra
  const rootRef = useRef(null);

  const lock = useCallback((msg) => {
    session = null;
    setContent(null);
    setRevealed(new Set());
    setEditing(null);
    setNoteOf(null);
    setGenOpen(false);
    if (msg) toast(msg, { icon: "🔒", id: "vault-lock" });
  }, []);
  const expire = useCallback(() => lock("Baúl bloqueado por inactividad"), [lock]);

  // Al montar: si la sesión sigue viva, descifrar sin pedir la contraseña
  useEffect(() => {
    if (!hasVault || !session) return;
    if (session.salt !== vault.salt) return lock();
    decryptVault(session.key, vault)
      .then(setContent)
      .catch(() => lock());
    // Se vuelve a descifrar si el baúl cambia desde otro dispositivo
  }, [hasVault, vault, lock]);

  // Bloqueo automático tras 5 min sin usar el baúl
  useEffect(() => {
    if (!content) return;
    const touch = () => session && (session.lastUse = Date.now());
    const el = rootRef.current;
    el?.addEventListener("pointerdown", touch);
    el?.addEventListener("keydown", touch);
    return () => {
      el?.removeEventListener("pointerdown", touch);
      el?.removeEventListener("keydown", touch);
    };
  }, [content]);

  const save = async (next) => {
    if (!session) return lock();
    const blob = await encryptVault(session.key, session.salt, next, session.iter);
    setContent(next);
    session.lastUse = Date.now();
    await setVault(blob);
  };

  const create = async (master) => {
    const salt = newSalt();
    const key = await deriveKey(master, salt);
    session = { key, salt, iter: 310000, lastUse: Date.now() };
    const empty = { passwords: [], recovery: [] };
    await setVault(await encryptVault(key, salt, empty));
    setContent(empty);
    toast.success("Baúl creado");
  };

  const unlock = async (master) => {
    const key = await deriveKey(master, vault.salt, vault.iter || 310000);
    const data = await decryptVault(key, vault); // lanza si es incorrecta
    session = { key, salt: vault.salt, iter: vault.iter || 310000, lastUse: Date.now() };
    setContent(data);
  };

  const changeMaster = async (current, next) => {
    const key = await deriveKey(current, vault.salt, vault.iter || 310000);
    const data = await decryptVault(key, vault);
    const salt = newSalt();
    const newKey = await deriveKey(next, salt);
    const blob = await encryptVault(newKey, salt, data);
    session = { key: newKey, salt, iter: 310000, lastUse: Date.now() };
    setContent(data);
    await setVault(blob);
  };

  const toggleReveal = (id) =>
    setRevealed((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const q = query.trim().toLowerCase();
  // Revisión de seguridad: débiles, repetidas y sin cambios en más de un año
  const [audit, setAudit] = useState(null); // null | "weak" | "reused" | "old"
  const issues = useMemo(() => {
    const list = content?.passwords ?? [];
    const count = new Map();
    for (const p of list) if (p.password) count.set(p.password, (count.get(p.password) || 0) + 1);
    const yearAgo = Date.now() - 365 * 86400000;
    const of = (p) => ({
      weak: !!p.password && strength(p.password).label === "Débil",
      reused: (count.get(p.password) || 0) > 1,
      old: !!p.updatedAt && p.updatedAt < yearAgo,
    });
    const map = new Map(list.map((p) => [p.id, of(p)]));
    const n = (k) => [...map.values()].filter((x) => x[k]).length;
    return { map, weak: n("weak"), reused: n("reused"), old: n("old") };
  }, [content]);
  const passwords = useMemo(
    () =>
      (content?.passwords ?? [])
        .filter((p) => !q || `${p.name} ${p.user} ${p.url}`.toLowerCase().includes(q))
        .filter((p) => !audit || issues.map.get(p.id)?.[audit])
        .sort((a, b) => (a.name || "").localeCompare(b.name || "", "es")),
    [content, q, audit, issues]
  );
  const recovery = useMemo(
    () =>
      (content?.recovery ?? [])
        .filter((r) => !q || `${r.service} ${r.note}`.toLowerCase().includes(q))
        .sort((a, b) => (a.service || "").localeCompare(b.service || "", "es")),
    [content, q]
  );

  const upsert = (kind, item) => {
    const list = content[kind];
    const exists = list.some((x) => x.id === item.id);
    const next = { ...content, [kind]: exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item] };
    return save(next);
  };
  const remove = async ({ kind, item }) => {
    await save({ ...content, [kind]: content[kind].filter((x) => x.id !== item.id) });
    setToDelete(null);
    toast("Eliminado del baúl", { icon: "🗑️" });
  };
  const toggleUsed = (rec, i) =>
    upsert("recovery", { ...rec, codes: rec.codes.map((c, j) => (j === i ? { ...c, used: !c.used } : c)) });

  const chip = (active) =>
    active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };
  const iconBtn = "flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] opacity-70 transition-[opacity,transform] hover:bg-white/10 hover:opacity-100 active:scale-90";

  return (
    <div
      ref={rootRef}
      style={{ border: `2px solid ${theme}`, color: textTheme, backgroundColor: `${theme}90` }}
      className="h-full rounded-xl flex flex-col overflow-hidden"
    >
      <div style={{ backgroundColor: theme }} className="relative h-14 shrink-0 flex items-center justify-center px-2">
        <div className="flex items-center gap-3">
          <div className="ft-title text-xl font-bold uppercase">Baúl</div>
          {content && <LockCountdown onExpire={expire} />}
        </div>
        {content && (
          <button
            type="button"
            onClick={() => lock("Baúl bloqueado")}
            title="Bloquear ahora"
            aria-label="Bloquear baúl"
            className="absolute right-2 flex items-center gap-1 rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase hover:bg-white/10"
          >
            <LockIcon size={18} weight="duotone" /> Bloquear
          </button>
        )}
      </div>

      {!hasVault ? (
        <MasterForm mode="create" onSubmit={create} theme={theme} textTheme={textTheme} />
      ) : !content ? (
        <MasterForm mode="unlock" onSubmit={unlock} theme={theme} textTheme={textTheme} />
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1 px-3 pt-3">
            <button type="button" onClick={() => setTab("passwords")} style={chip(tab === "passwords")} className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase">
              Contraseñas {content.passwords.length}
            </button>
            <button type="button" onClick={() => setTab("recovery")} style={chip(tab === "recovery")} className="rounded-[3px] px-2 py-1 font-mono text-[11px] font-bold uppercase">
              Códigos de recuperación {content.recovery.length}
            </button>
            <label className="relative ml-auto">
              <MagnifyingGlassIcon size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 opacity-60" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar…"
                aria-label="Buscar en el baúl"
                style={{ color: textTheme, outline: `1px solid ${textTheme}40` }}
                className="h-7 w-32 rounded-[3px] bg-black/40 pl-7 pr-2 font-mono text-xs placeholder:opacity-40"
              />
            </label>
            <button
              type="button"
              onClick={() => setGenOpen(true)}
              aria-label="Abrir el generador de contraseñas"
              title="Generador de contraseñas"
              style={{ color: textTheme, outline: `1px solid ${textTheme}40` }}
              className="flex h-7 w-7 items-center justify-center rounded-[3px] hover:bg-white/10 active:scale-90"
            >
              <DiceFiveIcon size={17} weight="duotone" />
            </button>
            <button
              type="button"
              onClick={() => setEditing({ kind: tab, item: null })}
              aria-label={tab === "passwords" ? "Agregar contraseña" : "Agregar códigos de recuperación"}
              title="Agregar"
              style={{ backgroundColor: textTheme, color: theme }}
              className="flex h-7 w-7 items-center justify-center rounded-[3px] active:scale-90"
            >
              <PlusIcon size={16} weight="bold" />
            </button>
          </div>

          <div style={{ "--theme": textTheme }} className={`flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-1.5 ${styles.scrollContainer}`}>
            {tab === "passwords" && content.passwords.length > 0 && (
              <div className="ft-rise mb-1 flex flex-wrap items-center gap-1.5 rounded-[4px] bg-black/40 px-2 py-1.5 font-mono text-[11px]" role="group" aria-label="Revisión de seguridad">
                <ShieldCheckIcon size={16} weight="duotone" className="shrink-0" />
                {issues.weak + issues.reused + issues.old === 0 ? (
                  <span className="opacity-80">Todo en orden: sin contraseñas débiles ni repetidas</span>
                ) : (
                  <>
                    <span className="opacity-70">Revisión:</span>
                    {[
                      ["weak", issues.weak, "débiles"],
                      ["reused", issues.reused, "repetidas"],
                      ["old", issues.old, "con más de 1 año"],
                    ]
                      .filter(([, n]) => n > 0)
                      .map(([k, n, label]) => (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={audit === k}
                          onClick={() => setAudit((a) => (a === k ? null : k))}
                          style={audit === k ? { backgroundColor: textTheme, color: theme } : { outline: `1px solid ${textTheme}50` }}
                          className="rounded-[3px] px-1.5 py-0.5 font-bold transition-transform active:scale-95"
                        >
                          {n} {label}
                        </button>
                      ))}
                    {audit && (
                      <button type="button" onClick={() => setAudit(null)} className="ml-auto opacity-60 hover:opacity-100">
                        Ver todas
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            {tab === "passwords" &&
              (passwords.length === 0 ? (
                <Empty text={q ? "Nada coincide" : "Aún no hay contraseñas"} />
              ) : (
                passwords.map((p) => {
                  const shown = revealed.has(p.id);
                  const href = hrefOf(p.url);
                  const title = p.name || hostOf(p.url) || "Sin nombre";
                  return (
                    <div key={p.id} className="group flex items-center gap-2 rounded-[4px] bg-black/50 px-2 py-1.5">
                      {p.note ? (
                        <TooltipProvider delayDuration={150}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button type="button" onClick={() => setNoteOf(p)} aria-label={`Ver nota de ${title}`} className="shrink-0">
                                <SiteIcon item={p} />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs whitespace-pre-wrap break-words font-mono text-xs">{p.note}</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        <SiteIcon item={p} />
                      )}
                      <div className="min-w-0 flex-1 leading-tight">
                        {href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer" title={`Abrir ${hostOf(p.url)}`} className="flex max-w-full items-center gap-1 text-sm font-semibold hover:underline">
                            <span className="truncate">{title}</span>
                            <ArrowSquareOutIcon size={13} className="shrink-0 opacity-50" aria-hidden />
                          </a>
                        ) : (
                          <div className="truncate text-sm font-semibold">{title}</div>
                        )}
                        {p.user && (
                          <button type="button" onClick={() => copySecret(p.user, "Usuario")} title="Copiar usuario" className="block max-w-full truncate font-mono text-[10px] opacity-60 hover:opacity-100">
                            {p.user}
                          </button>
                        )}
                      </div>
                      <span className="w-[110px] truncate text-right font-mono text-xs tracking-wider" aria-label={shown ? "Contraseña visible" : "Contraseña oculta"}>
                        {shown ? p.password : MASK}
                      </span>
                      {p.note ? (
                        <button type="button" onClick={() => setNoteOf(p)} aria-label={`Ver nota de ${title}`} title="Ver nota" className={iconBtn}>
                          <ChatTextIcon size={17} />
                        </button>
                      ) : (
                        <span className="h-7 w-7 shrink-0" aria-hidden />
                      )}
                      <button type="button" onClick={() => toggleReveal(p.id)} aria-label={shown ? `Ocultar contraseña de ${p.name}` : `Mostrar contraseña de ${p.name}`} title={shown ? "Ocultar" : "Mostrar"} className={iconBtn}>
                        {shown ? <EyeSlashIcon size={17} /> : <EyeIcon size={17} />}
                      </button>
                      <button type="button" onClick={() => copySecret(p.password, "Contraseña")} aria-label={`Copiar contraseña de ${p.name}`} title="Copiar contraseña" className={iconBtn}>
                        <CopyIcon size={17} />
                      </button>
                      <button type="button" onClick={() => setEditing({ kind: "passwords", item: p })} aria-label={`Editar ${p.name}`} title="Editar" className={iconBtn}>
                        <PencilSimpleIcon size={16} />
                      </button>
                    </div>
                  );
                })
              ))}

            {tab === "recovery" &&
              (recovery.length === 0 ? (
                <Empty text={q ? "Nada coincide" : "Guarda aquí los códigos de recuperación de tus cuentas (2FA)"} />
              ) : (
                recovery.map((r) => {
                  const shown = revealed.has(r.id);
                  const left = r.codes.filter((c) => !c.used).length;
                  return (
                    <div key={r.id} className="flex flex-col gap-1.5 rounded-[4px] bg-black/50 p-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheckIcon size={20} weight="duotone" className="shrink-0" />
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="truncate text-sm font-semibold">{r.service || "Sin nombre"}</div>
                          <div className="font-mono text-[10px] opacity-60" style={{ color: left === 0 ? "#f87171" : left <= 2 ? "#facc15" : undefined }}>
                            {left} de {r.codes.length} sin usar{r.note ? ` · ${r.note}` : ""}
                          </div>
                        </div>
                        <button type="button" onClick={() => toggleReveal(r.id)} aria-label={shown ? `Ocultar códigos de ${r.service}` : `Mostrar códigos de ${r.service}`} title={shown ? "Ocultar" : "Mostrar"} className={iconBtn}>
                          {shown ? <EyeSlashIcon size={17} /> : <EyeIcon size={17} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copySecret(r.codes.filter((c) => !c.used).map((c) => c.code).join("\n"), "Códigos sin usar")}
                          aria-label={`Copiar códigos sin usar de ${r.service}`}
                          title="Copiar todos los sin usar"
                          className={iconBtn}
                        >
                          <CopyIcon size={17} />
                        </button>
                        <button type="button" onClick={() => setEditing({ kind: "recovery", item: r })} aria-label={`Editar ${r.service}`} title="Editar" className={iconBtn}>
                          <PencilSimpleIcon size={16} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                        {r.codes.map((c, i) => (
                          <div key={i} className="group/code flex items-center gap-1 rounded-[3px] bg-white/5 px-1.5 py-0.5 font-mono text-[11px]">
                            <button
                              type="button"
                              onClick={() => toggleUsed(r, i)}
                              title={c.used ? "Marcar como no usado" : "Marcar como usado"}
                              aria-label={`${c.used ? "Desmarcar" : "Marcar"} código ${i + 1} como usado`}
                              className={`flex-1 truncate text-left ${c.used ? "line-through opacity-40" : ""}`}
                            >
                              {shown ? c.code : "•••• ••••"}
                            </button>
                            {!c.used && (
                              <button type="button" onClick={() => copySecret(c.code, "Código")} aria-label={`Copiar código ${i + 1}`} className="opacity-0 transition-opacity group-hover/code:opacity-70 hover:!opacity-100 focus:opacity-100">
                                <CopyIcon size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              ))}
          </div>

          <div className="flex shrink-0 items-center justify-between px-3 py-1.5 font-mono text-[10px] opacity-60">
            <span className="flex items-center gap-1">
              <LockOpenIcon size={12} /> Cifrado en tu navegador · se bloquea a los 5 min sin uso
            </span>
            <button type="button" onClick={() => setChangeOpen(true)} className="underline-offset-2 hover:underline">
              Cambiar contraseña maestra
            </button>
          </div>
        </>
      )}

      {editing && (
        <ItemEditor
          kind={editing.kind}
          item={editing.item}
          initialPassword={editing.password}
          onCopy={(v) => copySecret(v, "Contraseña")}
          theme={theme}
          textTheme={textTheme}
          onClose={() => setEditing(null)}
          onSave={async (item) => {
            await upsert(editing.kind, item);
            setEditing(null);
            toast.success("Guardado en el baúl");
          }}
          onDelete={() => {
            setToDelete({ kind: editing.kind, item: editing.item });
            setEditing(null);
          }}
        />
      )}

      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="w-[95vw] max-w-md gap-3">
          <DialogTitle className="ft-title uppercase">Generador</DialogTitle>
          <DialogDescription className="sr-only">Genera contraseñas, UUID y tokens</DialogDescription>
          <PasswordGenerator
            theme={theme}
            textTheme={textTheme}
            onCopy={(v) => copySecret(v, "Clave")}
            useLabel="Guardar en el baúl"
            onUse={(password) => {
              setGenOpen(false);
              setEditing({ kind: "passwords", item: null, password });
            }}
          />
        </DialogContent>
      </Dialog>

      <ChangeMaster open={changeOpen} onOpenChange={setChangeOpen} onSubmit={changeMaster} theme={theme} textTheme={textTheme} />

      <Dialog open={!!noteOf} onOpenChange={(v) => !v && setNoteOf(null)}>
        <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="max-w-md">
          <DialogTitle className="ft-title uppercase">Nota · {noteOf?.name || hostOf(noteOf?.url)}</DialogTitle>
          <DialogDescription className="sr-only">Nota guardada con esta contraseña</DialogDescription>
          <p className="max-h-[50dvh] overflow-y-auto whitespace-pre-wrap break-words rounded-[4px] bg-black/40 p-3 font-mono text-sm text-ft-ink/85">{noteOf?.note}</p>
          <div className="flex justify-end gap-2">
            {hrefOf(noteOf?.url) && (
              <a href={hrefOf(noteOf.url)} target="_blank" rel="noopener noreferrer" style={{ color: textTheme, border: `1px solid ${textTheme}60` }} className="flex items-center gap-1.5 rounded-[4px] px-3 py-2 font-mono text-xs font-bold uppercase">
                <ArrowSquareOutIcon size={15} /> Abrir sitio
              </a>
            )}
            <button type="button" onClick={() => setNoteOf(null)} style={{ backgroundColor: textTheme, color: theme }} className="rounded-[4px] px-3 py-2 font-mono text-xs font-bold uppercase">
              Cerrar
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{toDelete?.item?.name || toDelete?.item?.service}”?</AlertDialogTitle>
            <AlertDialogDescription style={{ color: `${textTheme}b0` }}>Se borrará del baúl. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={{ color: theme, backgroundColor: textTheme }} className="font-bold">
              Cancelar
            </AlertDialogCancel>
            <Button variant="destructive" className="font-bold" onClick={() => remove(toDelete)}>
              Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Empty({ text }) {
  return <p className="py-10 text-center font-mono text-xs opacity-60">{text}</p>;
}

/* ---------- crear / desbloquear ---------- */
function MasterForm({ mode, onSubmit, theme, textTheme }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const create = mode === "create";
  const st = strength(pw);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (create) {
      if (pw.length < 10) return setError("Usa al menos 10 caracteres");
      if (pw !== pw2) return setError("Las contraseñas no coinciden");
    }
    if (!pw) return;
    setBusy(true);
    try {
      await onSubmit(pw);
    } catch {
      setError("Contraseña maestra incorrecta");
      await new Promise((r) => setTimeout(r, 800)); // frena los intentos a ciegas
    } finally {
      setBusy(false);
      setPw("");
      setPw2("");
    }
  };

  const field = { color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme };
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <VaultIcon size={52} weight="duotone" />
      <p className="max-w-xs text-center text-sm font-semibold">
        {create ? "Crea una contraseña maestra para tu baúl" : "Baúl bloqueado"}
      </p>
      <div className="relative w-full max-w-xs">
        <input
          autoFocus
          type={show ? "text" : "password"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Contraseña maestra"
          aria-label="Contraseña maestra"
          autoComplete={create ? "new-password" : "current-password"}
          style={field}
          className="h-10 w-full rounded px-3 pr-10 font-mono text-sm placeholder:opacity-40"
        />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar" : "Mostrar"} className="absolute right-2 top-1/2 -translate-y-1/2 opacity-70 hover:opacity-100">
          {show ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
      {create && (
        <>
          <input
            type={show ? "text" : "password"}
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            placeholder="Repítela"
            aria-label="Repetir contraseña maestra"
            autoComplete="new-password"
            style={field}
            className="h-10 w-full max-w-xs rounded px-3 font-mono text-sm placeholder:opacity-40"
          />
          {pw && (
            <div className="w-full max-w-xs">
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full origin-left transition-transform" style={{ backgroundColor: st.color, transform: `scaleX(${st.pct})` }} />
              </div>
              <span className="font-mono text-[10px]" style={{ color: st.color }}>{st.label}</span>
            </div>
          )}
          <p className="max-w-xs text-center font-mono text-[10px] text-ft-warn">
            Si la olvidas no hay forma de recuperar el contenido: nadie más la conoce.
          </p>
        </>
      )}
      {error && <p className="font-mono text-xs text-ft-danger">⚠ {error}</p>}
      <Button type="submit" disabled={busy || !pw} style={{ color: theme, backgroundColor: textTheme }} className="ft-grad h-10 w-full max-w-xs font-bold">
        {busy ? "Un momento…" : create ? "CREAR BAÚL" : "DESBLOQUEAR"}
      </Button>
    </form>
  );
}

/* ---------- editor de elementos ---------- */
function ItemEditor({ kind, item, initialPassword = "", onCopy, onSave, onDelete, onClose, theme, textTheme }) {
  const isPw = kind === "passwords";
  const [draft, setDraft] = useState(() =>
    isPw
      ? { id: item?.id ?? uid8(), name: item?.name ?? "", url: item?.url ?? "", user: item?.user ?? "", password: item?.password ?? initialPassword, note: item?.note ?? "" }
      : { id: item?.id ?? uid8(), service: item?.service ?? "", note: item?.note ?? "", codesText: (item?.codes ?? []).map((c) => c.code).join("\n") }
  );
  const [show, setShow] = useState(!item);
  const [genOpen, setGenOpen] = useState(false);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const st = strength(draft.password);
  const field = { color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme };
  const input = "h-9 w-full rounded px-2 font-mono text-sm placeholder:opacity-40";

  const submit = (e) => {
    e.preventDefault();
    if (isPw) {
      if (!draft.name.trim() && !draft.url.trim()) return toast.error("Ponle un nombre o una URL");
      if (!draft.password) return toast.error("Falta la contraseña");
      onSave({ ...draft, name: draft.name.trim() || hostOf(draft.url), updatedAt: Date.now() });
    } else {
      const codes = parseCodes(draft.codesText);
      if (!draft.service.trim()) return toast.error("Indica el servicio");
      if (!codes.length) return toast.error("Pega al menos un código");
      // Conserva qué códigos ya estaban marcados como usados
      const usedBefore = new Set((item?.codes ?? []).filter((c) => c.used).map((c) => c.code));
      onSave({ id: draft.id, service: draft.service.trim(), note: draft.note.trim(), codes: codes.map((code) => ({ code, used: usedBefore.has(code) })), updatedAt: Date.now() });
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="max-h-[92dvh] w-[95vw] max-w-md gap-3 overflow-y-auto">
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          {item ? "Editar" : "Nuevo"} {isPw ? "acceso" : "juego de códigos"}
        </DialogTitle>
        <DialogDescription className="sr-only">Editor del baúl</DialogDescription>
        <form onSubmit={submit} className="flex flex-col gap-2" autoComplete="off">
          {isPw ? (
            <>
              <input autoFocus value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Nombre (p. ej. GitHub)" aria-label="Nombre" maxLength={80} style={field} className={input} />
              <input value={draft.url} onChange={(e) => set("url", e.target.value)} placeholder="Sitio (opcional)" aria-label="Sitio web" maxLength={300} style={field} className={input} />
              <input value={draft.user} onChange={(e) => set("user", e.target.value)} placeholder="Usuario o correo" aria-label="Usuario" maxLength={200} autoComplete="off" style={field} className={input} />
              <div className="flex gap-1">
                <input
                  type={show ? "text" : "password"}
                  value={draft.password}
                  onChange={(e) => set("password", e.target.value)}
                  placeholder="Contraseña"
                  aria-label="Contraseña"
                  autoComplete="new-password"
                  maxLength={500}
                  style={field}
                  className={input}
                />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} title={show ? "Ocultar" : "Mostrar"} style={field} className="flex h-9 w-9 shrink-0 items-center justify-center rounded">
                  {show ? <EyeSlashIcon size={17} /> : <EyeIcon size={17} />}
                </button>
                <button
                  type="button"
                  onClick={() => setGenOpen((v) => !v)}
                  aria-expanded={genOpen}
                  aria-label="Generar contraseña segura"
                  title="Generar contraseña segura"
                  style={genOpen ? { backgroundColor: textTheme, color: theme } : field}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded"
                >
                  <DiceFiveIcon size={18} weight="duotone" />
                </button>
              </div>
              {genOpen && (
                <div className="ft-rise rounded-[4px] p-3" style={{ outline: `1px solid ${textTheme}40` }}>
                  <PasswordGenerator
                    theme={theme}
                    textTheme={textTheme}
                    onCopy={onCopy}
                    useLabel="Usar esta"
                    onUse={(v) => {
                      set("password", v);
                      setShow(true);
                      setGenOpen(false);
                    }}
                  />
                </div>
              )}
              {draft.password && !genOpen && (
                <div className="flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full origin-left" style={{ backgroundColor: st.color, transform: `scaleX(${st.pct})` }} />
                  </div>
                  <span className="font-mono text-[10px]" style={{ color: st.color }}>{st.label}</span>
                </div>
              )}
              <textarea value={draft.note} onChange={(e) => set("note", e.target.value)} placeholder="Notas (opcional)" aria-label="Notas" rows={2} maxLength={2000} style={{ ...field, color: "var(--ft-ink)" }} className="w-full resize-none rounded p-2 font-mono text-xs placeholder:opacity-40" />
            </>
          ) : (
            <>
              <input autoFocus value={draft.service} onChange={(e) => set("service", e.target.value)} placeholder="Servicio (p. ej. Google, GitHub)" aria-label="Servicio" maxLength={80} style={field} className={input} />
              <textarea
                value={draft.codesText}
                onChange={(e) => set("codesText", e.target.value)}
                placeholder={"Pega los códigos: uno por línea\nabcd-efgh\nijkl-mnop"}
                aria-label="Códigos de recuperación"
                rows={7}
                spellCheck={false}
                style={{ ...field, color: "var(--ft-ink)" }}
                className="w-full resize-none rounded p-2 font-mono text-xs placeholder:opacity-40"
              />
              <span className="-mt-1 font-mono text-[10px] opacity-60">{parseCodes(draft.codesText).length} códigos</span>
              <input value={draft.note} onChange={(e) => set("note", e.target.value)} placeholder="Nota (opcional, p. ej. cuenta del trabajo)" aria-label="Nota" maxLength={120} style={field} className={input} />
            </>
          )}
          <div className="mt-1 flex gap-2">
            {item && (
              <Button type="button" variant="destructive" onClick={onDelete} className="h-10 font-bold">
                <TrashIcon size={17} /> Eliminar
              </Button>
            )}
            <Button type="submit" style={{ color: theme, backgroundColor: textTheme }} className="ft-grad h-10 flex-1 font-bold">
              <KeyIcon size={17} weight="duotone" /> Guardar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- cambiar contraseña maestra ---------- */
function ChangeMaster({ open, onOpenChange, onSubmit, theme, textTheme }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [next2, setNext2] = useState("");
  const [busy, setBusy] = useState(false);
  const field = { color: textTheme, outline: `1px solid ${textTheme}60`, backgroundColor: theme };
  const reset = () => (setCur(""), setNext(""), setNext2(""));

  const submit = async (e) => {
    e.preventDefault();
    if (next.length < 10) return toast.error("La nueva contraseña necesita al menos 10 caracteres");
    if (next !== next2) return toast.error("Las contraseñas nuevas no coinciden");
    setBusy(true);
    try {
      await onSubmit(cur, next);
      toast.success("Contraseña maestra cambiada");
      reset();
      onOpenChange(false);
    } catch {
      toast.error("La contraseña actual no es correcta");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => (reset(), onOpenChange(v))}>
      <DialogContent style={{ color: textTheme, backgroundColor: theme, border: `1px solid ${textTheme}` }} className="w-[95vw] max-w-sm gap-3">
        <DialogTitle className="text-center font-bold" style={{ color: textTheme }}>
          Cambiar contraseña maestra
        </DialogTitle>
        <DialogDescription className="text-center font-mono text-[11px]" style={{ color: `${textTheme}a0` }}>
          El baúl se vuelve a cifrar con la nueva
        </DialogDescription>
        <form onSubmit={submit} className="flex flex-col gap-2">
          <input type="password" value={cur} onChange={(e) => setCur(e.target.value)} placeholder="Contraseña actual" aria-label="Contraseña actual" autoComplete="current-password" style={field} className="h-9 rounded px-2 font-mono text-sm placeholder:opacity-40" />
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="Nueva contraseña" aria-label="Nueva contraseña" autoComplete="new-password" style={field} className="h-9 rounded px-2 font-mono text-sm placeholder:opacity-40" />
          <input type="password" value={next2} onChange={(e) => setNext2(e.target.value)} placeholder="Repite la nueva" aria-label="Repetir nueva contraseña" autoComplete="new-password" style={field} className="h-9 rounded px-2 font-mono text-sm placeholder:opacity-40" />
          <Button type="submit" disabled={busy || !cur || !next} style={{ color: theme, backgroundColor: textTheme }} className="ft-grad h-10 font-bold">
            {busy ? "Cifrando…" : "Cambiar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
