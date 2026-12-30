"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useState } from "react";
import { clock } from "./formato";
import { useInterval } from "./puente";
import { Btn, Ring, Segmented } from "./ui";
import { MODES, quedan, useTimer } from "./cuentaAtras";
// Temporizador de enfoque (pomodoro). La cuenta vive en src/store/timer.ts: sigue
// aunque se oculte la tarjeta y también se maneja desde la barra de menús.
export default function Timer() {
    const s = useTimer();
    const { mode, done, pick, toggle, reset, skip } = s;
    const [, pintar] = useState(0);
    const running = s.endsAt != null;
    useInterval(() => pintar((n) => n + 1), running ? 250 : null);
    const left = quedan(s);
    const total = MODES[mode].min * 60;
    return (<div className="flex h-full flex-col items-center justify-center gap-5">
      <Segmented label="Modo del temporizador" value={mode} onChange={pick} options={Object.keys(MODES).map((m) => ({ value: m, label: MODES[m].label }))}/>
      <div className={running ? "ft-timer-live" : ""}>
        <Ring value={1 - left / total} size={210} stroke={12}>
          <div className="flex flex-col items-center gap-1">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={clock(left)} initial={{ y: -8, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.18 }} className="font-mono text-5xl font-bold tabular-nums text-ft-ink">
                {clock(left)}
              </motion.span>
            </AnimatePresence>
            <span className="ft-label">{running ? "En marcha" : left < total && left > 0 ? "En pausa" : MODES[mode].label}</span>
          </div>
        </Ring>
      </div>
      <div className="flex items-center gap-2">
        <Btn onClick={reset} aria-label="Reiniciar" title="Reiniciar">
          <RotateCcw size={14}/>
        </Btn>
        <Btn variant="solid" onClick={toggle} className="min-w-32">
          {running ? <Pause size={14}/> : <Play size={14}/>} {running ? "Pausar" : left < total && left > 0 ? "Seguir" : "Empezar"}
        </Btn>
        <Btn onClick={skip} aria-label="Saltar al siguiente" title="Siguiente">
          <SkipForward size={14}/>
        </Btn>
      </div>
      <div className="flex items-center gap-1.5" aria-label={`Bloques completados: ${done}`}>
        {Array.from({ length: 4 }, (_, i) => (<span key={i} className={`ft-pip ${i < done % 4 || (done > 0 && done % 4 === 0) ? "is-on" : ""}`}/>))}
        <span className="ml-2 font-mono text-[11px] text-ft-muted">{done} hoy</span>
      </div>
    </div>);
}
