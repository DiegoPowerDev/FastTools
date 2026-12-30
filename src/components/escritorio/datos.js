// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
class Fallo extends Error {
    pos;
    constructor(m, pos) {
        super(m);
        this.pos = pos;
    }
}
const NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const TXT = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const HONDO = 400;
function analizar(s) {
    let i = 0;
    const blanco = () => {
        while (i < s.length && " \t\n\r".includes(s[i]))
            i++;
    };
    const ver = () => (i < s.length ? `«${s[i]}»` : "el final del texto");
    const texto = () => {
        TXT.lastIndex = i;
        const m = TXT.exec(s);
        if (m) {
            i += m[0].length;
            return JSON.parse(m[0]);
        }
        // Busca qué rompe la cadena
        for (let k = i + 1; k < s.length; k++) {
            if (s[k] === "\n")
                throw new Fallo("Falta cerrar las comillas en esta línea", i);
            if (s[k] < " ")
                throw new Fallo("Hay un tabulador o carácter de control dentro de un texto", k);
            if (s[k] === "\\") {
                if (!/^\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/.test(s.slice(k, k + 6)))
                    throw new Fallo("Barra invertida «\\» mal usada: escríbela doble", k);
                k++;
            }
        }
        throw new Fallo("Falta cerrar las comillas de este texto", i);
    };
    const valor = (nivel) => {
        if (nivel > HONDO)
            throw new Fallo("Demasiados niveles anidados", i);
        blanco();
        const c = s[i];
        if (c === "{") {
            const v = [];
            i++;
            blanco();
            if (s[i] === "}")
                return i++, { t: "obj", v };
            for (;;) {
                blanco();
                if (s[i] === "}")
                    throw new Fallo("Sobra la coma antes de «}»", i);
                if (s[i] !== '"')
                    throw new Fallo(s[i] === "'" ? "Las claves van con comillas dobles, no simples" : `Se esperaba una clave entre comillas dobles y hay ${ver()}`, i);
                const k = texto();
                blanco();
                if (s[i] !== ":")
                    throw new Fallo(`Faltan los dos puntos después de «${k}»`, i);
                i++;
                v.push([k, valor(nivel + 1)]);
                blanco();
                if (s[i] === ",")
                    i++;
                else if (s[i] === "}")
                    return i++, { t: "obj", v };
                else
                    throw new Fallo(i >= s.length ? "Falta cerrar una llave «}»" : `Falta una coma o cerrar la llave: hay ${ver()}`, i);
            }
        }
        if (c === "[") {
            const v = [];
            i++;
            blanco();
            if (s[i] === "]")
                return i++, { t: "arr", v };
            for (;;) {
                blanco();
                if (s[i] === "]")
                    throw new Fallo("Sobra la coma antes de «]»", i);
                v.push(valor(nivel + 1));
                blanco();
                if (s[i] === ",")
                    i++;
                else if (s[i] === "]")
                    return i++, { t: "arr", v };
                else
                    throw new Fallo(i >= s.length ? "Falta cerrar un corchete «]»" : `Falta una coma o cerrar el corchete: hay ${ver()}`, i);
            }
        }
        if (c === '"')
            return { t: "txt", v: texto() };
        NUM.lastIndex = i;
        const n = NUM.exec(s);
        if (n) {
            i += n[0].length;
            if (/[\w.]/.test(s[i] ?? ""))
                throw new Fallo("Número mal escrito", i - n[0].length);
            return { t: "num", v: n[0] };
        }
        const p = /^[A-Za-z_]+/.exec(s.slice(i, i + 40))?.[0];
        if (p === "true" || p === "false")
            return (i += p.length), { t: "bool", v: p === "true" };
        if (p === "null")
            return (i += 4), { t: "nul" };
        if (i >= s.length)
            throw new Fallo("El texto termina antes de tiempo: falta un valor", i);
        throw new Fallo(c === "'" ? "Los textos van con comillas dobles, no simples" : p ? `«${p}» no es un valor de JSON: ¿le faltan las comillas?` : `No se esperaba ${ver()} aquí`, i);
    };
    if (s.charCodeAt(0) === 0xfeff)
        i = 1;
    const r = valor(0);
    blanco();
    if (i < s.length)
        throw new Fallo("Hay algo más después del final del JSON", i);
    return r;
}
export function leerJson(s) {
    try {
        return { nodo: analizar(s) };
    }
    catch (e) {
        const pos = e instanceof Fallo ? e.pos : 0;
        const antes = s.slice(0, pos).split("\n");
        return { error: { mensaje: e instanceof Error ? e.message : String(e), linea: antes.length, columna: antes[antes.length - 1].length + 1, pos } };
    }
}
export function escribirJson(n, sangria = 2, nivel = 0) {
    const salto = sangria ? "\n" + " ".repeat(sangria * (nivel + 1)) : "";
    const fin = sangria ? "\n" + " ".repeat(sangria * nivel) : "";
    switch (n.t) {
        case "obj":
            return n.v.length ? `{${n.v.map(([k, v]) => `${salto}${JSON.stringify(k)}:${sangria ? " " : ""}${escribirJson(v, sangria, nivel + 1)}`).join(",")}${fin}}` : "{}";
        case "arr":
            return n.v.length ? `[${n.v.map((v) => salto + escribirJson(v, sangria, nivel + 1)).join(",")}${fin}]` : "[]";
        case "txt":
            return JSON.stringify(n.v);
        case "num":
            return n.v;
        case "bool":
            return String(n.v);
        default:
            return "null";
    }
}
/** Valor suelto como texto (para copiar o para una celda) */
export const comoTexto = (n) => (n.t === "txt" || n.t === "num" ? n.v : n.t === "bool" ? String(n.v) : n.t === "nul" ? "" : escribirJson(n, 0));
export const FORMATOS = [
    { value: "make", label: "Make" },
    { value: "zapier", label: "Zapier" },
    { value: "ghl", label: "GoHighLevel" },
    { value: "n8n", label: "n8n" },
    { value: "js", label: "Código" },
];
const SIMPLE = /^[A-Za-z_$][\w$]*$/;
const conPuntos = (ruta) => ruta.map((s, i) => (typeof s === "number" ? `[${s}]` : SIMPLE.test(s) ? (i ? `.${s}` : s) : `[${JSON.stringify(s)}]`)).join("");
/** Ruta de un campo escrita como la espera cada plataforma. `modulo` es el número del módulo de Make */
export function rutaComo(ruta, formato, modulo = 1) {
    if (formato === "make") {
        // En Make las posiciones empiezan en 1 y los nombres raros van entre acentos graves
        const r = ruta.map((s) => (typeof s === "number" ? `[${s + 1}]` : `.${SIMPLE.test(s) && !s.includes("$") ? s : `\`${s}\``}`)).join("");
        return `{{${modulo}${r.startsWith("[") ? "." : ""}${r}}}`;
    }
    if (formato === "zapier")
        return ruta.map((s, i) => (typeof s === "number" ? "[]" : i && typeof ruta[i - 1] !== "number" ? `__${s}` : s)).join("");
    const p = conPuntos(ruta);
    const pegado = (base) => base + (p && !p.startsWith("[") ? "." : "") + p;
    if (formato === "ghl")
        return `{{${pegado("inboundWebhookRequest")}}}`;
    if (formato === "n8n")
        return `{{ ${pegado("$json")} }}`;
    return p;
}
export const rutaLegible = (ruta) => conPuntos(ruta) || "(todo)";
export function comparar(a, b, ruta = [], sale = []) {
    if (a.t !== b.t)
        sale.push({ ruta, tipo: "tipo", antes: a, ahora: b });
    else if (a.t === "obj" && b.t === "obj") {
        const ma = new Map(a.v);
        const mb = new Map(b.v);
        for (const [k, v] of ma) {
            const o = mb.get(k);
            if (o)
                comparar(v, o, [...ruta, k], sale);
            else
                sale.push({ ruta: [...ruta, k], tipo: "falta", antes: v });
        }
        for (const [k, v] of mb)
            if (!ma.has(k))
                sale.push({ ruta: [...ruta, k], tipo: "nuevo", ahora: v });
    }
    else if (a.t === "arr" && b.t === "arr") {
        for (let i = 0; i < Math.max(a.v.length, b.v.length); i++) {
            if (i >= b.v.length)
                sale.push({ ruta: [...ruta, i], tipo: "falta", antes: a.v[i] });
            else if (i >= a.v.length)
                sale.push({ ruta: [...ruta, i], tipo: "nuevo", ahora: b.v[i] });
            else
                comparar(a.v[i], b.v[i], [...ruta, i], sale);
        }
    }
    else if (comoTexto(a) !== comoTexto(b))
        sale.push({ ruta, tipo: "cambia", antes: a, ahora: b });
    return sale;
}
/** Listas de objetos dentro del JSON, de más a menos elementos (cada una puede ser un CSV) */
export function listas(n, ruta = [], sale = []) {
    if (n.t === "arr") {
        if (n.v.some((x) => x.t === "obj"))
            sale.push({ ruta, nodo: n });
    }
    else if (n.t === "obj")
        for (const [k, v] of n.v)
            listas(v, [...ruta, k], sale);
    return ruta.length ? sale : sale.sort((a, b) => b.nodo.v.length - a.nodo.v.length);
}
export function aTabla(n) {
    const columnas = [];
    const pos = new Map();
    const filas = (n.t === "arr" ? n.v : [n]).map((x) => {
        const fila = [];
        const poner = (k, v) => {
            let i = pos.get(k);
            if (i == null) {
                i = columnas.push(k) - 1;
                pos.set(k, i);
            }
            fila[i] = v;
        };
        const meter = (v, k) => {
            if (v.t === "obj" && v.v.length)
                for (const [h, w] of v.v)
                    meter(w, k ? `${k}.${h}` : h);
            else if (v.t === "arr" && v.v.every((y) => y.t !== "obj" && y.t !== "arr"))
                poner(k || "valor", v.v.map(comoTexto).join("; "));
            else
                poner(k || "valor", v.t === "obj" ? "" : comoTexto(v));
        };
        meter(x, "");
        return fila;
    });
    return { columnas, filas: filas.map((f) => columnas.map((_, i) => f[i] ?? "")) };
}
export function deTabla({ columnas, filas }, detectar = false) {
    const celda = (v) => {
        if (detectar) {
            if (v === "")
                return { t: "nul" };
            if (/^(true|false)$/i.test(v))
                return { t: "bool", v: v.toLowerCase() === "true" };
            // Ni ceros delante (códigos) ni números largos (teléfonos e ids)
            if (/^-?(?:0|[1-9]\d{0,8})(?:\.\d+)?$/.test(v))
                return { t: "num", v };
        }
        return { t: "txt", v };
    };
    return { t: "arr", v: filas.map((f) => ({ t: "obj", v: columnas.map((c, i) => [c, celda(f[i] ?? "")]) })) };
}
/** Separador más probable: el que divide las primeras líneas en más columnas y siempre igual */
function separador(s) {
    const muestra = s.slice(0, 20000);
    let mejor = ",";
    let nota = 0;
    for (const sep of [",", ";", "\t", "|"]) {
        const f = partir(muestra, sep).slice(0, 15).filter((x) => x.length > 1 || x[0]);
        const n = f[0]?.length ?? 0;
        const p = n < 2 ? 0 : n * (f.filter((x) => x.length === n).length / f.length);
        if (p > nota)
            [mejor, nota] = [sep, p];
    }
    return mejor;
}
function partir(s, sep) {
    const filas = [];
    let fila = [];
    let c = "";
    let dentro = false;
    for (let i = 0; i < s.length; i++) {
        const x = s[i];
        if (dentro) {
            if (x !== '"')
                c += x;
            else if (s[i + 1] === '"')
                (c += '"'), i++;
            else
                dentro = false;
        }
        else if (x === '"' && !c.trim())
            (c = ""), (dentro = true);
        else if (x === sep)
            fila.push(c), (c = "");
        else if (x === "\n" || x === "\r") {
            if (x === "\r" && s[i + 1] === "\n")
                i++;
            fila.push(c);
            filas.push(fila);
            fila = [];
            c = "";
        }
        else
            c += x;
    }
    if (c || fila.length)
        filas.push([...fila, c]);
    return filas;
}
/** Primera fila con datos = cabecera. Completa nombres vacíos y distingue los repetidos */
export function conCabecera(filas) {
    const llenas = filas.filter((f) => f.some((c) => c.trim()));
    if (!llenas.length)
        return { columnas: [], filas: [] };
    const ancho = llenas.reduce((n, f) => Math.max(n, f.length), 0);
    const vistos = new Set();
    const columnas = Array.from({ length: ancho }, (_, i) => {
        const base = llenas[0][i]?.trim() || `Columna ${i + 1}`;
        let n = base;
        for (let k = 2; vistos.has(n); k++)
            n = `${base} ${k}`;
        vistos.add(n);
        return n;
    });
    return { columnas, filas: llenas.slice(1).map((f) => columnas.map((_, i) => f[i] ?? "")) };
}
export function leerCsv(texto) {
    const s = texto.replace(/^\ufeff/, "");
    // Excel a veces declara el separador en la primera línea: «sep=;»
    const m = /^sep=(.)\r?\n/i.exec(s);
    return conCabecera(partir(m ? s.slice(m[0].length) : s, m ? m[1] : separador(s)));
}
export function escribirCsv({ columnas, filas }, sep = ",") {
    const c = (v) => (/["\n\r]/.test(v) || v.includes(sep) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return [columnas, ...filas].map((f) => f.map(c).join(sep)).join("\r\n") + "\r\n";
}
/** Texto de un archivo: UTF-8 y, si no lo es, el de Excel en español (Windows-1252) */
export function decodificar(b) {
    if (b[0] === 0xff && b[1] === 0xfe)
        return new TextDecoder("utf-16le").decode(b);
    if (b[0] === 0xfe && b[1] === 0xff)
        return new TextDecoder("utf-16be").decode(b);
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(b);
    }
    catch {
        return new TextDecoder("windows-1252").decode(b);
    }
}
