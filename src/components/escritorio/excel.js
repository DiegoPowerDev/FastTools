// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { strFromU8, unzipSync } from "fflate";
import { conCabecera } from "./datos";
// Lector mínimo de .xlsx: valores de cada hoja, sin formatos ni fórmulas (se usa el último resultado guardado)
const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
const todos = (n, tag) => Array.from(n.getElementsByTagNameNS("*", tag));
const columna = (ref) => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
// Los trozos de lectura fonética (rPh) no son parte del texto
const textoDe = (n) => todos(n, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent ?? "").join("");
const FECHAS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
function fecha(serie, desde1904) {
    const iso = new Date(Math.round((serie - (desde1904 ? 24107 : 25569)) * 86400) * 1000).toISOString();
    return serie % 1 ? iso.slice(0, 19).replace("T", " ") : iso.slice(0, 10);
}
/** Un número largo (teléfono, id) nunca en notación científica, y sin restos de coma flotante */
function numero(v) {
    const n = Number(v);
    if (!Number.isFinite(n))
        return v;
    if (/^-?\d+$/.test(v))
        return v;
    if (Number.isInteger(n) && Math.abs(n) < 1e21)
        return BigInt(n).toString();
    return String(Number(n.toPrecision(15)));
}
export function leerExcel(bytes) {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
        throw new Error("Es un Excel antiguo (.xls) o con contraseña: guárdalo como .xlsx o CSV");
    let z;
    try {
        z = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/.test(f.name) && f.originalSize < 200e6 });
    }
    catch {
        throw new Error("El archivo no es un Excel válido");
    }
    const parte = (n) => (z[n] ? xml(strFromU8(z[n])) : null);
    const libro = parte("xl/workbook.xml");
    if (!libro)
        throw new Error("El archivo no es un Excel válido");
    const rels = new Map(todos(parte("xl/_rels/workbook.xml.rels") ?? libro, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));
    const textos = todos(parte("xl/sharedStrings.xml") ?? xml("<a/>"), "si").map(textoDe);
    const desde1904 = /^(1|true)$/.test(todos(libro, "workbookPr")[0]?.getAttribute("date1904") ?? "");
    const estilos = parte("xl/styles.xml");
    const propios = new Map(todos(estilos ?? xml("<a/>"), "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? ""]));
    const xfs = estilos ? todos(estilos, "cellXfs")[0] : undefined;
    const esFecha = (xfs ? todos(xfs, "xf") : []).map((x) => {
        const id = Number(x.getAttribute("numFmtId"));
        const f = propios.get(id)?.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
        return f != null ? /[dmyhs]/i.test(f) && !/[0#]/.test(f.replace(/s\.0+/gi, "")) : FECHAS.has(id);
    });
    const hojas = todos(libro, "sheet").flatMap((h) => {
        const id = h.getAttribute("r:id") ?? h.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
        const ruta = rels.get(id) ?? "";
        const doc = parte(ruta.startsWith("/") ? ruta.slice(1) : `xl/${ruta}`);
        if (!doc)
            return [];
        const filas = todos(doc, "row").map((r) => {
            const fila = [];
            todos(r, "c").forEach((c, k) => {
                const ref = c.getAttribute("r");
                const tipo = c.getAttribute("t");
                const v = todos(c, "v")[0]?.textContent ?? "";
                const estilo = Number(c.getAttribute("s") ?? 0);
                fila[ref ? columna(ref) : k] =
                    tipo === "s" ? (textos[Number(v)] ?? "") : tipo === "inlineStr" ? textoDe(c) : tipo === "b" ? (v === "1" ? "Sí" : "No") : tipo === "e" ? "" : tipo === "str" || tipo === "d" || !v ? v : esFecha[estilo] ? fecha(Number(v), desde1904) : numero(v);
            });
            return Array.from(fila, (x) => x ?? "");
        });
        return [{ nombre: h.getAttribute("name") ?? "Hoja", tabla: conCabecera(filas) }];
    });
    if (!hojas.length)
        throw new Error("El Excel no tiene hojas con datos");
    return hojas;
}
