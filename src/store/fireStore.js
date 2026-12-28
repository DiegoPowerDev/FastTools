import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { db, auth } from "@/firebase/config";
import { authFetch } from "@/lib/authFetch";
import { THEME_KEYS, applyLiveTheme, manualTheme, normalizeAdaptive, persistedValue } from "@/store/liveTheme";
import {
  PERSISTED_KEYS,
  createDefaultUserData,
  migrateUserData,
} from "@/store/defaults";

function arrayMove(arr, from, to) {
  const cloned = [...arr];
  const item = cloned.splice(from, 1)[0];
  cloned.splice(to, 0, item);
  return cloned;
}

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------------------------------------------
   Sincronización con Firestore
   - Solo se escriben los campos que cambiaron (no el documento entero):
     dos dispositivos abiertos ya no se pisan entre sí.
   - Las escrituras se agrupan (debounce) para no escribir en cada tecla.
   - Los snapshots entrantes solo actualizan campos que realmente cambiaron
     y nunca pisan un campo que el usuario está editando (pendiente).
   ------------------------------------------------------------------ */
const SAVE_DELAY_MS = 400;
const pendingKeys = new Set(); // cambios locales aún no enviados
const inFlightKeys = new Set(); // cambios enviados sin confirmar
let saveTimer = null;
let saveWaiters = [];

const isDirty = (key) => pendingKeys.has(key) || inFlightKeys.has(key);

export const fireStore = createStore((set, get) => {
  // Guarda un conjunto de campos. Devuelve una promesa que se resuelve
  // cuando esos cambios están escritos en Firestore.
  const save = (keys) => {
    const state = get();
    if (state.isLoadingFromFirestore || !state.uid) return Promise.resolve();
    keys.forEach((k) => PERSISTED_KEYS.includes(k) && pendingKeys.add(k));
    return new Promise((resolve) => {
      saveWaiters.push(resolve);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => get().flushSave(), SAVE_DELAY_MS);
    });
  };

  // Atajo: cambia el estado local y programa el guardado de esos campos.
  const setAndSave = (partial) => {
    set(partial);
    return save(Object.keys(partial));
  };

  const defaults = createDefaultUserData(null);

  return {
    ...defaults,
    uid: null,
    loading: true,
    error: null,
    isLoadingFromFirestore: false,

    setMode: (mode) => setAndSave({ mode }),
    setBackgroundType: (backgroundType) => setAndSave({ backgroundType }),
    setCompleted: (completed) => set({ completed }),
    setPeriod: (period) => set({ period }),

    moveColor: (from, to) =>
      setAndSave({ colors: arrayMove(get().colors, from, to) }),
    moveLink: (from, to) =>
      setAndSave({ links: arrayMove(get().links, from, to) }),
    moveNotes: (from, to) =>
      setAndSave({ notes: arrayMove(get().notes, from, to) }),

    // Cambios de tema a mano (si el tema adaptativo estaba activo, se desactiva)
    setTheme: (color) => setAndSave(manualTheme(get(), { theme: `#${color}` })),
    setTextTheme: (color) => setAndSave(manualTheme(get(), { textTheme: `#${color}` })),
    // Acento secundario y texto de lectura: "" = automático
    setAccent2Theme: (color) => setAndSave(manualTheme(get(), { accent2Theme: color ? `#${color.replace("#", "")}` : "" })),
    setInkTheme: (color) => setAndSave(manualTheme(get(), { inkTheme: color ? `#${color.replace("#", "")}` : "" })),
    // Un tema completo de una vez (una sola escritura)
    setPalette: ({ theme, textTheme, accent2Theme = "", inkTheme = "" }) => setAndSave(manualTheme(get(), { theme, textTheme, accent2Theme, inkTheme })),
    // Tema adaptativo al fondo: la preferencia se guarda; los colores no
    _themeBase: null,
    setAdaptiveTheme: (value) => {
      const adaptiveTheme = normalizeAdaptive({ ...get().adaptiveTheme, ...value });
      setAndSave({ adaptiveTheme });
      if (adaptiveTheme.mode === "off") applyLiveTheme(set, get, null);
    },
    applyLiveTheme: (palette) => applyLiveTheme(set, get, palette),

    loadUserData: () => {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        console.error("No hay usuario autenticado");
        set({ loading: false });
        return;
      }

      set({ isLoadingFromFirestore: true });
      let firstSnapshot = true;

      const unsubscribe = onSnapshot(
        doc(db, "stores", uid),
        (snapshot) => {
          if (!snapshot.exists()) {
            console.warn("⚠️ Store no encontrado para usuario existente.");
            set({
              loading: false,
              isLoadingFromFirestore: false,
              error: "Store no encontrado",
            });
            return;
          }
          // Eco de nuestra propia escritura local: el estado ya lo tiene.
          if (!firstSnapshot && snapshot.metadata.hasPendingWrites) return;

          const data = snapshot.data();
          const current = get();
          const updates = {};
          for (const key of PERSISTED_KEYS) {
            if (!(key in data) || isDirty(key)) continue;
            if (!same(data[key], persistedValue(current, key))) updates[key] = data[key];
          }
          // Con el tema adaptativo activo, un tema que llega de otro dispositivo
          // reemplaza el tema guardado (no los colores que se ven ahora)
          if (current._themeBase) {
            const base = { ...current._themeBase };
            let touched = false;
            for (const k of THEME_KEYS) {
              if (k in updates) {
                base[k] = updates[k];
                delete updates[k];
                touched = true;
              }
            }
            if (touched) updates._themeBase = base;
          }

          if (firstSnapshot) {
            firstSnapshot = false;
            set({
              ...updates,
              uid,
              loading: false,
              isLoadingFromFirestore: false,
            });
            // Migración de datos antiguos (sin perder nada)
            const fixes = migrateUserData(get());
            if (Object.keys(fixes).length) setAndSave(fixes);
            // Si se cierra la pestaña con cambios pendientes, enviarlos ya
            const flushOnHide = () => {
              if (document.visibilityState === "hidden") get().flushSave();
            };
            document.addEventListener("visibilitychange", flushOnHide);
            set({
              _detachSync: () =>
                document.removeEventListener("visibilitychange", flushOnHide),
            });
          } else if (Object.keys(updates).length) {
            set(updates); // cambios hechos desde otro dispositivo
          }
        },
        (error) => {
          console.error("❌ Error en onSnapshot:", error);
          set({
            error: error.message,
            loading: false,
            isLoadingFromFirestore: false,
          });
        }
      );

      return () => {
        unsubscribe();
        get()._detachSync?.();
      };
    },

    // Envía ya los cambios pendientes.
    flushSave: async () => {
      clearTimeout(saveTimer);
      const waiters = saveWaiters;
      saveWaiters = [];
      const keys = [...pendingKeys];
      pendingKeys.clear();
      const uid = get().uid;
      if (!keys.length || !uid) {
        waiters.forEach((r) => r());
        return;
      }

      const state = get();
      // El tema adaptado al fondo no se guarda: se guarda el elegido por el usuario
      const data = Object.fromEntries(keys.map((k) => [k, persistedValue(state, k)]));
      keys.forEach((k) => inFlightKeys.add(k));
      try {
        await updateDoc(doc(db, "stores", uid), data);
      } catch (err) {
        console.error("❌ Error guardando:", err);
        if (err.code === "not-found") {
          try {
            await setDoc(doc(db, "stores", uid), { ...data, uid }, { merge: true });
          } catch (setErr) {
            console.error("❌ Error al crear documento:", setErr);
          }
        } else {
          // Reintentar en el próximo guardado
          keys.forEach((k) => pendingKeys.add(k));
        }
      } finally {
        keys.forEach((k) => inFlightKeys.delete(k));
        waiters.forEach((r) => r());
      }
    },

    // Aplica un backup ya validado (lib/backup.js) y lo guarda de inmediato.
    importData: async (partial) => {
      // Una copia con tema reemplaza el tema guardado (y deja de adaptar el actual)
      if ("theme" in partial && get()._themeBase) set({ _themeBase: null });
      const saved = setAndSave(partial);
      await get().flushSave();
      await saved;
    },

    // Compatibilidad: guarda los campos indicados (o todos).
    saveToFirestore: (keys = PERSISTED_KEYS) => save(keys),

    setBackground: (background) => setAndSave({ background }),
    setMobileBackground: (mobileBackground) => setAndSave({ mobileBackground }),
    setApi: (api) => setAndSave({ api }),
    setSocketApi: (socketApi) => setAndSave({ socketApi }),
    setLoading: (state) => set({ loading: state }),
    setText: (text) => setAndSave({ text }),
    setTitle: (title) => setAndSave({ title }),

    setDisplayColors: () => setAndSave({ displayColors: !get().displayColors }),
    setDisplayLinks: () => setAndSave({ displayLinks: !get().displayLinks }),
    setTabs: (tab) => {
      const tabList = get().tabs || {};
      return setAndSave({ tabs: { ...tabList, [tab]: !tabList[tab] } });
    },

    setColors: (id, text, color) =>
      setAndSave({
        colors: (get().colors || []).map((c, i) =>
          i === id ? { ...c, nombre: text, color } : c
        ),
      }),
    setAllImages: (images) => set({ images }),
    setImages: (index, newUrl) =>
      set({
        images: (get().images || []).map((img, i) =>
          i === index - 1 ? newUrl : img
        ),
      }),

    setLinks: (id, text, link, icono) =>
      setAndSave({
        links: (get().links || []).map((c, i) =>
          i === id ? { ...c, nombre: text, link, icono } : c
        ),
      }),

    // extra: campos opcionales (p. ej. { folder }); el resto se conserva
    setNotes: (id, title, content, color1, color2, extra = {}) =>
      setAndSave({
        notes: get().notes.map((c, i) =>
          i === id ? { ...c, title, content, color1, color2, ...extra } : c
        ),
      }),
    setNoteFolders: (noteFolders) => setAndSave({ noteFolders }),
    setFavoriteFolders: (favoriteFolders) => setAndSave({ favoriteFolders }),
    setGradients: (gradients) => setAndSave({ gradients }),
    // Recibe el baúl YA cifrado (src/lib/vaultCrypto.js)
    setVault: (vault) => setAndSave({ vault }),
    setRestMinutes: (restMinutes) => setAndSave({ restMinutes }),
    setRotation: (patch) =>
      setAndSave({ rotation: { ...get().rotation, ...patch } }),
    setApiCollections: (updater) =>
      setAndSave({
        apiCollections:
          typeof updater === "function" ? updater(get().apiCollections ?? []) : updater,
      }),
    setApiEnv: (updater) =>
      setAndSave({
        apiEnv: typeof updater === "function" ? updater(get().apiEnv) : updater,
      }),

    newTask: async (taskData) => {
      const newId = get().lastTaskId + 1;
      return setAndSave({
        task: [...get().task, { ...taskData, id: newId }],
        lastTaskId: newId,
      });
    },
    completeTask: (taskId) =>
      setAndSave({
        task: get().task.map((t) =>
          t.id === taskId ? { ...t, state: "completed" } : t
        ),
      }),
    updateEndDateTask: (taskId, endDate) =>
      setAndSave({
        task: get().task.map((t) => (t.id === taskId ? { ...t, endDate } : t)),
      }),
    // Edita solo nombre y descripción; el resto de la tarea se conserva
    updateTask: (taskId, { name, descrition }) =>
      setAndSave({
        task: get().task.map((t) =>
          t.id === taskId ? { ...t, name, descrition } : t
        ),
      }),
    // Subtareas: [{ id, text, done }]
    addSubtask: (taskId, text) =>
      setAndSave({
        task: get().task.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: [
                  ...(t.subtasks ?? []),
                  { id: crypto.randomUUID(), text, done: false },
                ],
              }
            : t
        ),
      }),
    toggleSubtask: (taskId, subId) =>
      setAndSave({
        task: get().task.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: (t.subtasks ?? []).map((s) =>
                  s.id === subId ? { ...s, done: !s.done } : s
                ),
              }
            : t
        ),
      }),
    deleteSubtask: (taskId, subId) =>
      setAndSave({
        task: get().task.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: (t.subtasks ?? []).filter((s) => s.id !== subId) }
            : t
        ),
      }),
    restoreTask: (taskId) =>
      setAndSave({
        task: get().task.map((t) =>
          t.id === taskId ? { ...t, state: "attention" } : t
        ),
      }),
    deleteTask: async (taskId) => {
      const uid = auth.currentUser?.uid;
      try {
        // Guardar ya (sin esperar el debounce) antes de borrar los archivos
        const saved = setAndSave({
          task: get().task.filter((t) => t.id !== taskId),
        });
        await get().flushSave();
        await saved;
        await authFetch(`/api/task/${uid}/${taskId}`, { method: "DELETE" });
      } catch (error) {
        console.error("Error deleting task image", error);
      }
    },
    updateExpiredTasks: () => {
      const tasks = get().task;
      const now = new Date();
      let hasChanges = false;

      const updated = tasks.map((task) => {
        if (task.frequency === "special") return task;

        const end = task.endDate.toDate?.() ?? new Date(task.endDate);
        if (now < end) return task;

        let newStart = null;
        let newEnd = null;

        switch (task.frequency) {
          case "daily": {
            newStart = new Date();
            newStart.setHours(0, 0, 0, 0);
            newEnd = new Date(newStart);
            newEnd.setHours(23, 59, 59, 999);
            break;
          }
          case "weekly": {
            newStart = new Date(end);
            newStart.setDate(newStart.getDate() + 1);
            newStart.setHours(0, 0, 0, 0);
            newEnd = new Date(newStart);
            newEnd.setDate(newEnd.getDate() + 6);
            newEnd.setHours(23, 59, 59, 999);
            // Si estuvo vencida varias semanas, saltar directo a la semana actual
            while (newEnd < now) {
              newStart.setDate(newStart.getDate() + 7);
              newEnd.setDate(newEnd.getDate() + 7);
            }
            break;
          }
          case "monthly": {
            // El mes en curso (antes saltaba al mes siguiente y dejaba
            // el mes actual sin periodo)
            const today = new Date();
            newStart = new Date(today.getFullYear(), today.getMonth(), 1);
            newEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            newEnd.setHours(23, 59, 59, 999);
            break;
          }
          default:
            return task;
        }

        // Racha: periodos seguidos completados. Se rompe si este periodo
        // no se completó o si pasó más de un periodo sin abrir la app.
        // (los periodos encadenan sin hueco; 2 h de margen por el horario de verano)
        const skipped = newStart.getTime() - end.getTime() > 2 * 60 * 60 * 1000;
        const counted = task.state === "completed" ? (task.streak ?? 0) + 1 : 0;
        const bestStreak = Math.max(task.bestStreak ?? 0, counted);

        hasChanges = true;
        return {
          ...task,
          startDate: newStart,
          endDate: newEnd,
          state: "attention",
          streak: skipped ? 0 : counted,
          bestStreak,
        };
      });

      if (hasChanges) setAndSave({ task: updated });
    },
    addNote: async (taskId, note) => {
      const uid = get().uid;
      const noteId = crypto.randomUUID();
      let imageUrl = null;
      let imagePublicId = null;

      if (note.image) {
        const formData = new FormData();
        formData.append("file", note.image);
        const res = await authFetch(`/api/notes/${uid}/${taskId}/${noteId}`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error("Falló la subida");
        const data = await res.json();
        imageUrl = data.url;
        imagePublicId = data.publicId;
      }

      const newNote = {
        id: noteId,
        text: note.text ?? "",
        title: note.title ?? "",
        imageUrl,
        imagePublicId,
        createdAt: Date.now(),
      };

      return setAndSave({
        task: get().task.map((t) =>
          t.id === taskId ? { ...t, notes: [...(t.notes ?? []), newNote] } : t
        ),
      });
    },

    deleteNote: async (taskId, noteId) => {
      const uid = get().uid;
      const task = get().task.find((t) => t.id === taskId);
      const note = task?.notes?.find((n) => n.id === noteId);
      // Notas antiguas sin id: no se borran para no eliminar otras por error
      if (!note || noteId == null) return;

      if (note.imagePublicId) {
        await authFetch(`/api/notes/${uid}/${taskId}/${noteId}`, {
          method: "DELETE",
        });
      }

      return setAndSave({
        task: get().task.map((t) =>
          t.id === taskId
            ? { ...t, notes: t.notes.filter((n) => n.id !== noteId) }
            : t
        ),
      });
    },

    setHeaderArea: (updater) =>
      setAndSave({
        headerArea:
          typeof updater === "function" ? updater(get().headerArea) : updater,
      }),
    setToolbarArea: (updater) =>
      setAndSave({
        toolbarArea:
          typeof updater === "function" ? updater(get().toolbarArea) : updater,
      }),

    moveButton: (id, from, to) => {
      if (from === to) return;
      const source = get()[from];
      const target = get()[to];
      const item = source.find((b) => b.id === id);
      if (!item) return;
      return setAndSave({
        [from]: source.filter((b) => b.id !== id),
        [to]: [...target, item],
      });
    },
  };
});

// Sin selector devuelve todo el store (compatibilidad). Con selector, el
// componente solo se re-renderiza cuando cambia lo que selecciona.
export const useFireStore = (selector) =>
  useStore(fireStore, selector ?? ((s) => s));
