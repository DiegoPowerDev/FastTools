// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
// Medición de internet contra los servidores públicos de Cloudflare
// (speed.cloudflare.com). Se mide desde la ventana, no desde Rust: pasar los
// datos por el puente de Tauri falsearía las velocidades altas.
const BASE = "https://speed.cloudflare.com";
// Otro dominio a propósito: así los ecos van por su propia conexión y no hacen
// cola detrás de las descargas (falsearía la latencia con carga)
const PING = "https://one.one.one.one/cdn-cgi/trace";
const CALENTAR = 1500; // ms que no cuentan: la conexión aún está acelerando
export class Cancelada extends Error {
}
const mediana = (v) => {
    const s = [...v].sort((a, b) => a - b);
    return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};
const espera = (ms, signal) => new Promise((ok) => {
    const id = setTimeout(ok, ms);
    signal.addEventListener("abort", () => (clearTimeout(id), ok()), { once: true });
});
async function eco(signal) {
    const t = performance.now();
    const r = await fetch(PING, { cache: "no-store", signal });
    if (!r.ok)
        throw new Error(`HTTP ${r.status}`);
    const texto = await r.text();
    return { ms: performance.now() - t, texto };
}
/** Repite `lanzar` en paralelo durante `ms` y devuelve los Mbps una vez estabilizado */
async function caudal(lanzar, { hilos, ms, tope, signal, onMbps }) {
    const fin = new AbortController();
    const parar = () => fin.abort();
    signal.addEventListener("abort", parar, { once: true });
    const inicio = performance.now();
    let total = 0;
    let base = null; // punto donde empieza a contar
    let fallo = null;
    const muestras = [{ t: inicio, n: 0 }];
    const suma = (n) => {
        total += n;
    };
    const reloj = setInterval(() => {
        const t = performance.now();
        muestras.push({ t, n: total });
        if (!base && t - inicio >= CALENTAR)
            base = { t, n: total };
        // Velocidad del último segundo para la aguja
        const desde = muestras.find((m) => t - m.t <= 1000) ?? muestras[0];
        if (t > desde.t)
            onMbps(((total - desde.n) * 8) / (t - desde.t) / 1000);
        if (t - inicio >= ms || (total >= tope && t - inicio >= CALENTAR + 1500))
            parar();
    }, 150);
    await Promise.all(Array.from({ length: hilos }, async () => {
        while (!fin.signal.aborted) {
            try {
                await lanzar(fin.signal, suma);
            }
            catch (e) {
                if (fin.signal.aborted)
                    return;
                fallo = e;
                return;
            }
        }
    }));
    clearInterval(reloj);
    signal.removeEventListener("abort", parar);
    if (signal.aborted)
        throw new Cancelada();
    const ult = muestras[muestras.length - 1];
    const ref = base ?? muestras[0];
    const dt = ult.t - ref.t;
    // Todos los hilos fallaron antes de poder medir
    if (fallo && (!base || dt < 1000))
        throw fallo;
    return { mbps: dt > 0 ? ((ult.n - ref.n) * 8) / dt / 1000 : 0, bytes: total };
}
export async function medir(signal, avisar) {
    /* Latencia: la primera petición abre la conexión y no cuenta */
    avisar({ fase: "latencia", mbps: 0 });
    const primero = await eco(signal);
    const ecos = [];
    for (let i = 0; i < 12; i++) {
        ecos.push((await eco(signal)).ms);
        avisar({ ping: mediana(ecos) });
    }
    const ping = mediana(ecos);
    const saltos = ecos.slice(1).map((v, i) => Math.abs(v - ecos[i]));
    const jitter = saltos.reduce((a, b) => a + b, 0) / saltos.length;
    avisar({ ping, jitter });
    /* Bajada, con ecos en paralelo para ver cuánto sube la latencia */
    avisar({ fase: "bajada", mbps: 0 });
    const ocupada = [];
    const finEcos = new AbortController();
    const pararEcos = () => finEcos.abort();
    signal.addEventListener("abort", pararEcos, { once: true });
    const vigilar = (async () => {
        await espera(CALENTAR, finEcos.signal);
        while (!finEcos.signal.aborted) {
            try {
                ocupada.push((await eco(finEcos.signal)).ms);
            }
            catch {
                return;
            }
            await espera(400, finEcos.signal);
        }
    })();
    let trozo = 1_000_000; // crece si la línea es rápida
    let down;
    try {
        down = await caudal(async (s, suma) => {
            const t = performance.now();
            const r = await fetch(`${BASE}/__down?bytes=${trozo}`, { cache: "no-store", signal: s });
            if (!r.ok || !r.body)
                throw new Error(r.status === 429 ? "El servidor de medición pide esperar un momento" : `HTTP ${r.status}`);
            const lector = r.body.getReader();
            for (;;) {
                const { done, value } = await lector.read();
                if (done)
                    break;
                suma(value.byteLength);
            }
            if (performance.now() - t < 1500)
                trozo = Math.min(25_000_000, trozo * 2);
        }, { hilos: 6, ms: 10_000, tope: 400_000_000, signal, onMbps: (mbps) => avisar({ mbps }) });
    }
    finally {
        pararEcos();
        signal.removeEventListener("abort", pararEcos);
    }
    await vigilar;
    avisar({ down: down.mbps });
    /* Subida: XHR, porque fetch no informa del progreso de envío */
    avisar({ fase: "subida", mbps: 0 });
    const azar = new Uint8Array(65_536);
    crypto.getRandomValues(azar);
    const bloque = (n) => new Blob(Array.from({ length: Math.ceil(n / azar.length) }, () => azar));
    let envio = 500_000;
    const up = await caudal((s, suma) => new Promise((ok, no) => {
        const x = new XMLHttpRequest();
        const cortar = () => x.abort();
        const t = performance.now();
        let visto = 0;
        x.open("POST", `${BASE}/__up`);
        x.upload.onprogress = (e) => {
            suma(e.loaded - visto);
            visto = e.loaded;
        };
        x.onload = () => {
            s.removeEventListener("abort", cortar);
            if (x.status !== 200)
                return no(new Error(x.status === 429 ? "El servidor de medición pide esperar un momento" : `HTTP ${x.status}`));
            if (performance.now() - t < 1500)
                envio = Math.min(16_000_000, envio * 2);
            ok();
        };
        x.onerror = () => no(new Error("Se cortó la conexión"));
        x.onabort = () => ok();
        s.addEventListener("abort", cortar, { once: true });
        x.send(bloque(envio));
    }), { hilos: 4, ms: 9_000, tope: 200_000_000, signal, onMbps: (mbps) => avisar({ mbps }) });
    avisar({ up: up.mbps });
    return {
        at: Date.now(),
        down: down.mbps,
        up: up.mbps,
        ping,
        jitter,
        loaded: ocupada.length ? mediana(ocupada) : ping,
        bytes: down.bytes + up.bytes,
        server: /colo=(\w+)/.exec(primero.texto)?.[1] ?? "",
    };
}
