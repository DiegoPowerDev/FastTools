"use client";
// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { ArrowDown, ArrowUp, Play, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Btn, Label, Stat, cx } from "./ui";
import { bytes } from "./formato";
import { useLocal } from "./puente";
import { Cancelada, medir } from "./velocidad";
import { toast } from "./puente";
const MARCAS = [0, 5, 10, 50, 100, 250, 500, 1000];
const FASES = { latencia: "Midiendo latencia", bajada: "Midiendo bajada", subida: "Midiendo subida" };
const ARCO = 240; // grados del velocímetro
// Escala por tramos: las marcas quedan a la misma distancia
const posicion = (mbps) => {
    const i = MARCAS.findIndex((m) => mbps < m);
    if (i < 0)
        return 1;
    if (i === 0)
        return 0;
    return (i - 1 + (mbps - MARCAS[i - 1]) / (MARCAS[i] - MARCAS[i - 1])) / (MARCAS.length - 1);
};
const cifra = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
const punto = (p, r) => {
    const a = ((p * ARCO - ARCO / 2 - 90) * Math.PI) / 180;
    return [130 + Math.cos(a) * r, 126 + Math.sin(a) * r];
};
const arco = (r) => {
    const [x1, y1] = punto(0, r);
    const [x2, y2] = punto(1, r);
    return `M${x1} ${y1} A${r} ${r} 0 1 1 ${x2} ${y2}`;
};
function resumen(r) {
    if (r.down >= 100 && r.up >= 20 && r.loaded < 100)
        return "Excelente: varios videos 4K, videollamadas y juegos en línea a la vez";
    if (r.down >= 25 && r.up >= 5)
        return r.loaded > 200 ? "Buena velocidad, pero la latencia sube mucho con la línea ocupada: se notará en juegos y llamadas" : "Buena: video 4K y videollamadas sin problemas";
    if (r.down >= 8 && r.up >= 1.5)
        return "Suficiente para video HD y una videollamada";
    return "Lenta: el video en HD y las videollamadas pueden cortarse";
}
// Medidor de velocidad de internet. Solo mide al pulsar el botón: gasta datos.
export default function Speed() {
    const [fase, setFase] = useState(null);
    const [mbps, setMbps] = useState(0);
    const [parcial, setParcial] = useState({});
    const [historial, setHistorial] = useLocal("ft-speed-history", []);
    const [error, setError] = useState("");
    const control = useRef(null);
    useEffect(() => () => control.current?.abort(), []);
    const iniciar = async () => {
        const c = new AbortController();
        control.current = c;
        setError("");
        setParcial({});
        setMbps(0);
        try {
            const r = await medir(c.signal, ({ fase: f, mbps: v, ...resto }) => {
                if (c.signal.aborted)
                    return;
                if (f)
                    setFase(f);
                if (v != null)
                    setMbps(v);
                if (Object.keys(resto).length)
                    setParcial((p) => ({ ...p, ...resto }));
            });
            setParcial({});
            setHistorial((h) => [r, ...h].slice(0, 12));
            setMbps(r.down);
        }
        catch (e) {
            setMbps(0);
            setParcial({});
            if (c.signal.aborted || e instanceof Cancelada)
                toast("Medición detenida", "info");
            else
                setError(e instanceof TypeError ? "Sin conexión con el servidor de medición. Revisa tu internet." : `No se pudo medir: ${e instanceof Error ? e.message : String(e)}`);
        }
        finally {
            setFase(null);
            control.current = null;
        }
    };
    const ultimo = historial[0];
    const ver = fase ? parcial : (ultimo ?? {});
    const aguja = fase ? mbps : (ultimo?.down ?? 0);
    const p = posicion(aguja);
    const [ax, ay] = punto(p, 74);
    const ms = (v) => (v == null ? "—" : `${v.toFixed(0)} ms`);
    const max = Math.max(1, ...historial.map((h) => Math.max(h.down, h.up)));
    return (<div className="flex h-full min-h-0 flex-col gap-3 overflow-auto pr-1 *:shrink-0">
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        <div className="relative w-[260px]">
          <svg viewBox="0 0 260 200" className="block w-full" role="img" aria-label={`${cifra(aguja)} megabits por segundo`}>
            <path d={arco(104)} fill="none" stroke="var(--ft-text)" strokeOpacity={0.14} strokeWidth={13} strokeLinecap="round"/>
            <path d={arco(104)} fill="none" stroke={fase === "subida" ? "var(--ft-accent-2)" : "var(--ft-text)"} strokeWidth={13} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} opacity={p > 0 ? 1 : 0} className="ft-speed-arc"/>
            {MARCAS.map((m, i) => {
            const [x, y] = punto(i / (MARCAS.length - 1), 84);
            return (<text key={m} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="var(--ft-muted)" fontFamily="var(--font-mono)">
                  {m}
                </text>);
        })}
            {fase && <circle cx={ax} cy={ay} r={3.5} fill="var(--ft-ink)"/>}
          </svg>
          <div className="absolute inset-x-0 top-[78px] flex flex-col items-center">
            <span className="font-mono text-4xl font-bold leading-none text-ft-ink tabular-nums">{fase === "latencia" ? (parcial.ping ?? 0).toFixed(0) : cifra(aguja)}</span>
            <span className="mt-1 font-mono text-[11px] text-ft-muted">{fase === "latencia" ? "ms" : "Mbps"}</span>
          </div>
          <span className="ft-label absolute inset-x-0 bottom-1 text-center" role="status">
            {fase ? FASES[fase] : ultimo ? "Última bajada" : "Listo para medir"}
          </span>
        </div>
        <div className="flex min-w-[200px] flex-1 flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Bajada" value={<span className="flex items-center gap-1"><ArrowDown size={15} className="text-ft-accent"/>{ver.down == null ? "—" : cifra(ver.down)}</span>} sub="Mbps"/>
            <Stat label="Subida" value={<span className="flex items-center gap-1"><ArrowUp size={15} className="text-ft-accent2"/>{ver.up == null ? "—" : cifra(ver.up)}</span>} sub="Mbps"/>
            <Stat label="Latencia" value={ms(ver.ping)} sub={ver.jitter == null ? "en reposo" : `varía ${ver.jitter.toFixed(0)} ms`}/>
            <Stat label="Con carga" value={ms(ver.loaded)} sub="latencia al descargar"/>
          </div>
          {fase ? (<Btn variant="danger" onClick={() => control.current?.abort()}>
              <Square size={13}/> Detener
            </Btn>) : (<Btn variant="solid" onClick={iniciar}>
              <Play size={14}/> {ultimo ? "Medir otra vez" : "Medir velocidad"}
            </Btn>)}
        </div>
      </div>

      {error && <p className="ft-alert tone-danger">{error}</p>}
      {!fase && !error && ultimo && <p className="text-[13px] leading-relaxed text-ft-ink">{resumen(ultimo)}</p>}
      <p className="font-mono text-[10px] leading-relaxed text-ft-muted">
        {ultimo && !fase ? `Servidor de Cloudflare ${ultimo.server} · gastó ${bytes(ultimo.bytes)} · ` : ""}Dura unos 20 s y puede gastar hasta 600 MB en líneas muy rápidas.
      </p>

      {historial.length > 0 && (<div className="flex flex-col gap-1.5">
          <Label right={<button type="button" onClick={() => setHistorial([])} className="ft-icon-btn" aria-label="Borrar las mediciones" title="Borrar las mediciones">
                <Trash2 size={13}/>
              </button>}>
            Mediciones
          </Label>
          <ul className="flex flex-col gap-1">
            {historial.map((h, i) => (<li key={h.at} className={cx("grid grid-cols-[92px_minmax(0,1fr)_104px_52px] items-center gap-2 font-mono text-[11px]", i > 0 && "opacity-75")}>
                <span className="text-ft-muted">{new Date(h.at).toLocaleString("es", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                <span className="flex flex-col gap-0.5" aria-hidden>
                  <span className="h-1 origin-left rounded-full bg-ft-accent" style={{ transform: `scaleX(${h.down / max})` }}/>
                  <span className="h-1 origin-left rounded-full bg-ft-accent2" style={{ transform: `scaleX(${h.up / max})` }}/>
                </span>
                <span className="text-right text-ft-ink tabular-nums">
                  ↓{cifra(h.down)} ↑{cifra(h.up)}
                </span>
                <span className="text-right text-ft-muted tabular-nums">{h.ping.toFixed(0)} ms</span>
              </li>))}
          </ul>
        </div>)}
    </div>);
}
