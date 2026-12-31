import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import toast from "react-hot-toast";
import { IconCheck, IconListCheck, IconPlus, IconRepeat, IconSearch, IconX } from "@tabler/icons-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useFireStore } from "@/store/fireStore";
import { useClock } from "@/hooks/useClock";
import TaskDialog from "../task/task";
import CreateTask from "../task/createTask";
import PixelIcon, { iconFor } from "../task/PixelIcon";
import { FREQ, dueLabel, isDone, isRoutine, isUrgent, relative, streakInfo, taskStatus, toDate } from "../task/taskUtils";
import { NotifyButton } from "../task/TaskNotifier";
import { cn } from "@/lib/utils";

const ROUTINE_FREQS = ["daily", "weekly", "monthly"];
const byEnd = (a, b) => (toDate(a.endDate) ?? 0) - (toDate(b.endDate) ?? 0);
const SHADOW = { textShadow: "0 1px 2px #000, 0 0 8px #000, 0 0 2px #000" };

// La renovación de rutinas vive en app/welcome/page.jsx (funciona aunque esta vista no esté montada).
export default function ScheduleTable() {
  const { task, theme, textTheme, completeTask, restoreTask } = useFireStore(
    useShallow((s) => ({
      task: s.task,
      theme: s.theme,
      textTheme: s.textTheme,
      completeTask: s.completeTask,
      restoreTask: s.restoreTask,
    }))
  );
  const now = useClock(60000); // solo reagrupa una vez por minuto
  const [showTasks, setShowTasks] = useState(false);
  const [showRoutines, setShowRoutines] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [creating, setCreating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(null);

  const q = query.trim().toLowerCase();
  const all = task ?? [];

  const view = useMemo(() => {
    const match = (t) => `${t.name ?? ""} ${t.descrition ?? ""}`.toLowerCase().includes(q);
    if (q) {
      return { found: all.filter(match).sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || byEnd(a, b)) };
    }
    const urgent = [], tasks = [], done = [], routines = [];
    for (const t of all) {
      if (isUrgent(t, now)) urgent.push(t);
      else if (isRoutine(t)) routines.push(t);
      else if (isDone(t)) done.push(t);
      else tasks.push(t);
    }
    urgent.sort((a, b) => Number(toDate(b.endDate) < now) - Number(toDate(a.endDate) < now) || byEnd(a, b));
    tasks.sort(byEnd);
    done.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
    routines.sort((a, b) => ROUTINE_FREQS.indexOf(a.frequency) - ROUTINE_FREQS.indexOf(b.frequency) || Number(isDone(a)) - Number(isDone(b)) || byEnd(a, b));
    const allRoutines = all.filter(isRoutine);
    return { urgent, tasks, done, routines, routineDone: allRoutines.filter(isDone).length, routineTotal: allRoutines.length };
  }, [all, q, now]);

  const toggle = (t) => {
    if (isDone(t)) {
      restoreTask(t.id);
      toast("Marcada como pendiente", { icon: "↩️", id: `t-${t.id}` });
      return;
    }
    completeTask(t.id);
    toast(
      (tt) => (
        <span className="flex items-center gap-3">
          <span>
            <b>{t.name}</b> {isRoutine(t) ? "hecha por este periodo" : "completada"}
          </span>
          <button
            type="button"
            className="rounded-[3px] border border-current px-2 py-0.5 text-xs font-bold"
            onClick={() => {
              restoreTask(t.id);
              toast.dismiss(tt.id);
            }}
          >
            Deshacer
          </button>
        </span>
      ),
      { icon: "✅", id: `t-${t.id}`, duration: 4000 }
    );
  };

  const openTask = all.find((t) => t.id === openId);
  const slot = (t, i) => <Slot key={t.id} t={t} index={i} now={now} textTheme={textTheme} theme={theme} onOpen={setOpenId} onToggle={toggle} />;

  return (
    <TooltipProvider delayDuration={150} skipDelayDuration={300}>
      <div className="flex w-full flex-1 flex-col gap-6 px-3 pb-10 md:px-10" style={{ color: textTheme }}>
        {/* Barra flotante */}
        <div className="flex flex-wrap items-center gap-2">
          <BarButton onClick={() => setCreating(true)} textTheme={textTheme} theme={theme} label="Nueva tarea o rutina">
            <IconPlus size={16} /> Nueva
          </BarButton>
          <BarButton active={showTasks} onClick={() => setShowTasks((v) => !v)} textTheme={textTheme} theme={theme} label={showTasks ? "Ocultar tareas" : "Mostrar todas las tareas"}>
            <IconListCheck size={16} /> Tareas <span className="opacity-60">{view.tasks?.length ?? 0}</span>
          </BarButton>
          <BarButton active={showRoutines} onClick={() => setShowRoutines((v) => !v)} textTheme={textTheme} theme={theme} label={showRoutines ? "Ocultar rutinas" : "Mostrar rutinas"}>
            <IconRepeat size={16} /> Rutinas{" "}
            <span className="opacity-60">
              {view.routineDone ?? 0}/{view.routineTotal ?? 0}
            </span>
          </BarButton>
          <BarButton active={showDone} onClick={() => setShowDone((v) => !v)} textTheme={textTheme} theme={theme} label={showDone ? "Ocultar completadas" : "Mostrar completadas"}>
            <IconCheck size={16} /> <span className="opacity-60">{view.done?.length ?? 0}</span>
          </BarButton>
          <NotifyButton textTheme={textTheme} theme={theme} />
          {searching ? (
            <div className="relative">
              <IconSearch size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (setQuery(""), setSearching(false))}
                onBlur={() => !query && setSearching(false)}
                placeholder="Buscar…"
                aria-label="Buscar tareas"
                style={{ border: `1px solid ${textTheme}60`, color: textTheme }}
                className="h-9 w-48 rounded-[4px] bg-black/70 pl-8 pr-7 font-mono text-sm outline-none md:w-64"
              />
              <button type="button" aria-label="Cerrar búsqueda" onClick={() => (setQuery(""), setSearching(false))} className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100">
                <IconX size={14} />
              </button>
            </div>
          ) : (
            <BarButton onClick={() => setSearching(true)} textTheme={textTheme} theme={theme} label="Buscar">
              <IconSearch size={16} />
            </BarButton>
          )}
        </div>

        {q ? (
          <Row label={`Resultados · ${view.found.length}`} color={textTheme}>
            {view.found.map(slot)}
            {view.found.length === 0 && (
              <p key="sin-resultados" className="font-mono text-xs opacity-70" style={SHADOW}>
                Nada coincide con “{query}”
              </p>
            )}
          </Row>
        ) : (
          <>
            {view.urgent.length > 0 && (
              <Row label={`Urgente · ${view.urgent.length}`} color="#f87171">
                {view.urgent.map(slot)}
              </Row>
            )}
            {showTasks && (
              <Row label={`Tareas · ${view.tasks.length}`} color={textTheme}>
                {view.tasks.map(slot)}
              </Row>
            )}
            {showRoutines && (
              <Row label={`Rutinas · ${view.routineDone}/${view.routineTotal} hechas`} color={textTheme}>
                {view.routines.map(slot)}
              </Row>
            )}
            {showDone && (
              <Row label={`Completadas · ${view.done.length}`} color={textTheme}>
                {view.done.map(slot)}
                {view.done.length === 0 && (
                  <p key="sin-completadas" className="font-mono text-xs opacity-70" style={SHADOW}>
                    Aún no hay tareas completadas
                  </p>
                )}
              </Row>
            )}
          </>
        )}
      </div>

      {openTask && <TaskDialog key={openTask.id} task={openTask} open setOpen={(v) => !v && setOpenId(null)} />}
      <CreateTask open={creating} setOpen={setCreating} />
    </TooltipProvider>
  );
}

function BarButton({ active, onClick, label, textTheme, theme, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      style={active ? { backgroundColor: textTheme, color: theme, border: `1px solid ${textTheme}` } : { backgroundColor: "#000000b3", color: textTheme, border: `1px solid ${textTheme}50` }}
      className="flex h-9 items-center gap-1.5 rounded-[4px] px-3 font-mono text-xs font-bold uppercase tracking-wider transition-transform duration-150 hover:-translate-y-0.5 active:scale-95"
    >
      {children}
    </button>
  );
}

function Row({ label, color, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em]" style={{ color, ...SHADOW }}>
        {label}
      </div>
      <div className="flex flex-wrap gap-4">
        <AnimatePresence initial={false} mode="popLayout">
          {children}
        </AnimatePresence>
      </div>
    </section>
  );
}

/* ---------- ranura de inventario ---------- */
function Slot({ t, index, now, textTheme, theme, onOpen, onToggle }) {
  const done = isDone(t);
  const routine = isRoutine(t);
  const st = taskStatus(t, now);
  const overdue = !done && st.end && st.end < now;
  const left = done ? 1 : 1 - st.pct; // "durabilidad": tiempo restante
  const barColor = done ? "#4ade80" : overdue ? "#f87171" : `hsl(${Math.round(left * 120)}, 85%, 50%)`;
  const ring = done ? "#4ade80" : overdue ? "#f87171" : isUrgent(t, now) ? "#facc15" : textTheme;
  const notes = t.notes?.length ?? 0;
  const subs = t.subtasks ?? [];
  const subsDone = subs.filter((x) => x.done).length;
  const streak = streakInfo(t);
  const when = done ? (routine ? `se renueva ${relative(st.end, now)}` : "completada") : overdue ? `venció ${relative(st.end, now)}` : `vence ${dueLabel(st.end, now)}`;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, scale: 0.8, y: 8 }}
      animate={{ opacity: done ? 0.7 : 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.18 } }}
      transition={{ type: "spring", stiffness: 420, damping: 26, delay: Math.min(index, 16) * 0.025 }}
      style={{ "--ring": ring, borderColor: `${ring}66`, backgroundColor: "#000000c7" }}
      className="group relative flex w-[156px] flex-col items-center overflow-hidden rounded-[6px] border transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[0_10px_28px_-12px_var(--ring)]"
    >
      {/* barra de acento + franjas, como el resto de tarjetas */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: ring }} />
      <span aria-hidden className="absolute right-2 top-2 h-[5px] w-6 opacity-60" style={{ backgroundImage: `repeating-linear-gradient(-55deg, ${ring} 0 2px, transparent 2px 5px)` }} />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => onOpen(t.id)}
            aria-label={`${t.name} · ${when}`}
            className="flex w-full flex-col items-center gap-2 px-3 pb-2 pt-4 text-center focus-visible:outline-none"
          >
            <span
              style={{
                border: `2px solid ${ring}`,
                boxShadow: "inset 2px 2px 0 rgba(255,255,255,0.14), inset -2px -2px 0 rgba(0,0,0,0.55)",
              }}
              className="relative flex h-[84px] w-[84px] items-center justify-center bg-white/[0.04] group-focus-within:ring-2 group-focus-within:ring-[color:var(--ring)]"
            >
              <PixelIcon id={iconFor(t.name, routine)} size={56} className={cn("transition-transform duration-200 group-hover:scale-110", done && "opacity-60 grayscale")} />
              {/* contador de notas, como una pila de objetos */}
              {notes > 0 && (
                <span className="absolute bottom-1 right-1 font-mono text-xs font-black leading-none text-ft-ink" style={{ textShadow: "1px 1px 0 #3f3f3f" }}>
                  {notes}
                </span>
              )}
              {routine && !done && <IconRepeat size={13} className="absolute left-1 top-1 opacity-70" />}
              {subs.length > 0 && !done && (
                <span className="absolute right-1 top-1 font-mono text-[10px] font-black leading-none" style={{ color: subsDone === subs.length ? "#4ade80" : "#fff", textShadow: "1px 1px 0 #000" }}>
                  {subsDone}/{subs.length}
                </span>
              )}
              {done && (
                <span className="absolute -right-2.5 -top-2.5 flex h-6 w-6 items-center justify-center bg-[#4ade80] text-black" style={{ boxShadow: "inset -1px -1px 0 rgba(0,0,0,0.35)" }}>
                  <IconCheck size={16} stroke={3.5} />
                </span>
              )}
              {streak && streak.streak >= 2 && (
                <span
                  className="absolute -bottom-2.5 -left-2.5 flex h-6 min-w-6 items-center justify-center px-1 font-mono text-[11px] font-black leading-none text-black"
                  style={{ backgroundColor: streak.tier?.color ?? "#fb923c", boxShadow: "inset -1px -1px 0 rgba(0,0,0,0.35)" }}
                >
                  ×{streak.streak}
                </span>
              )}
            </span>

            <span className={cn("line-clamp-2 min-h-[2.5em] w-full text-sm font-bold leading-tight", done && "line-through opacity-70")}>{t.name}</span>
            <span className="w-full truncate font-mono text-[10px] opacity-70" style={{ color: overdue ? "#f87171" : undefined }}>
              {when}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] text-center">
          <div className="font-semibold normal-case tracking-normal">{t.name}</div>
          <div className="text-[10px] opacity-70">
            {routine ? `${FREQ[t.frequency].label} · ` : ""}
            {when}
          </div>
          {subs.length > 0 && <div className="text-[10px] opacity-70">Subtareas {subsDone}/{subs.length}</div>}
          {streak && streak.streak > 0 && (
            <div className="text-[10px] font-bold" style={{ color: streak.tier?.color ?? "#fb923c" }}>
              Racha: {streak.text}
              {streak.tier ? ` · ${streak.tier.label}` : ""}
            </div>
          )}
        </TooltipContent>
      </Tooltip>

      {/* barra de "durabilidad" = tiempo restante */}
      <span aria-hidden className="h-[3px] w-full bg-white/10">
        <span className="block h-full origin-left" style={{ backgroundColor: barColor, transform: `scaleX(${Math.max(left, 0.04)})` }} />
      </span>

      {/* Completar rápido: siempre visible, dentro de la tarjeta */}
      <button
        type="button"
        onClick={() => onToggle(t)}
        aria-label={done ? `Marcar “${t.name}” como pendiente` : `Completar “${t.name}”`}
        style={done ? { color: "#000", backgroundColor: "#4ade80" } : { color: theme, backgroundColor: textTheme }}
        className="flex h-9 w-full items-center justify-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97]"
      >
        <IconCheck size={15} stroke={3} /> {done ? "Deshacer" : "Hecho"}
      </button>
    </motion.div>
  );
}
