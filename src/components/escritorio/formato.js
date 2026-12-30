// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
export const bytes = (n, digits = 1) => {
    if (!Number.isFinite(n) || n <= 0)
        return "0 B";
    const u = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    return `${(n / 1024 ** i).toFixed(i ? digits : 0)} ${u[i]}`;
};
export const rate = (n) => `${bytes(n)}/s`;
export const pct = (n) => `${Math.round(Math.max(0, Math.min(100, n)))}%`;
export const duration = (secs) => {
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
};
export const clock = (secs) => {
    const s = Math.max(0, Math.round(secs));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
