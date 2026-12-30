// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { create } from "zustand";
import { avisar, prepararAvisos } from "./puente";
import { latido } from "./latido";
import { toast } from "./puente";
export const MODES = {
    focus: { label: "Enfoque", min: 25 },
    short: { label: "Pausa", min: 5 },
    long: { label: "Pausa larga", min: 15 },
};
// Aviso sonoro corto (sin archivos)
function chime() {
    try {
        const ctx = new AudioContext();
        [880, 1320].forEach((f, i) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
            g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.5);
            o.connect(g).connect(ctx.destination);
            o.start(ctx.currentTime + i * 0.18);
            o.stop(ctx.currentTime + i * 0.18 + 0.55);
        });
        setTimeout(() => ctx.close(), 1500);
    }
    catch {
        /* sin audio */
    }
}
const HECHOS = "ft-timer-done";
const EN_CURSO = "ft-timer"; // sobrevive a recargar, no a cerrar
const dia = () => new Date().toLocaleDateString("sv");
/** Bloques de hoy. Antes se guardaba solo el número: se toma como de hoy */
function hechos() {
    try {
        const v = JSON.parse(localStorage.getItem(HECHOS) ?? "0");
        return typeof v === "number" ? v : v.dia === dia() ? v.n : 0;
    }
    catch {
        return 0;
    }
}
function enCurso() {
    try {
        const v = JSON.parse(sessionStorage.getItem(EN_CURSO) ?? "null");
        if (v && MODES[v.mode] && Number.isFinite(v.left))
            return v;
    }
    catch {
        /* sin datos */
    }
    return { mode: "focus", endsAt: null, left: MODES.focus.min * 60 };
}
export const quedan = (s) => (s.endsAt == null ? s.left : Math.max(0, (s.endsAt - Date.now()) / 1000));
// Cuenta por hora real, no por ticks. El latido no se detiene con la ventana oculta
let callar = () => { };
export const useTimer = create()((set, get) => {
    const parar = (left) => {
        callar();
        set({ endsAt: null, left });
    };
    const fin = () => {
        const s = get();
        if (s.endsAt == null || Date.now() < s.endsAt)
            return;
        parar(0);
        const foco = s.mode === "focus";
        if (foco) {
            const n = hechos() + 1;
            set({ done: n });
            localStorage.setItem(HECHOS, JSON.stringify({ n, dia: dia() }));
        }
        const texto = foco ? "¡Bloque de enfoque completado!" : "Fin de la pausa";
        chime();
        toast(texto, "info");
        if (!document.hasFocus())
            avisar(texto, foco ? "Toca descansar un poco." : "Listo para otro bloque de enfoque.");
    };
    const inicial = enCurso();
    if (inicial.endsAt != null)
        callar = latido(fin, 500);
    return {
        ...inicial,
        done: hechos(),
        pick: (mode) => {
            set({ mode, done: hechos() });
            parar(MODES[mode].min * 60);
        },
        toggle: () => {
            const s = get();
            if (s.endsAt != null)
                return parar(quedan(s));
            prepararAvisos();
            set({ done: hechos(), endsAt: Date.now() + (s.left > 0 ? s.left : MODES[s.mode].min * 60) * 1000 });
            callar();
            callar = latido(fin, 500);
        },
        reset: () => parar(MODES[get().mode].min * 60),
        skip: () => {
            const { mode, done, pick } = get();
            pick(mode === "focus" ? (done % 4 === 3 ? "long" : "short") : "focus");
        },
    };
});
useTimer.subscribe(({ mode, endsAt, left }) => {
    try {
        sessionStorage.setItem(EN_CURSO, JSON.stringify({ mode, endsAt, left }));
    }
    catch {
        /* sin espacio: solo en memoria */
    }
});
