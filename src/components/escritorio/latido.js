// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
/** Llama a fn cada ms aunque la ventana o la pestaña estén ocultas (los navegadores frenan setInterval, pero no el de un worker). Devuelve cómo pararlo */
export function latido(fn, ms) {
    try {
        const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: "text/javascript" }));
        const w = new Worker(url);
        URL.revokeObjectURL(url);
        let id;
        w.onmessage = fn;
        w.onerror = () => {
            w.terminate();
            id ??= setInterval(fn, ms);
        };
        return () => {
            w.terminate();
            clearInterval(id);
        };
    }
    catch {
        const id = setInterval(fn, ms);
        return () => clearInterval(id);
    }
}
