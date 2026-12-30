// Generado desde fasttools-tauri (node scripts/llevar-web.mjs): no editar a mano
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
export const CAMPOS = [
    { value: "nombre", label: "Nombre" },
    { value: "apellido", label: "Apellido" },
    { value: "completo", label: "Nombre completo (separar)" },
    { value: "correo", label: "Correo" },
    { value: "telefono", label: "Teléfono" },
    { value: "movil", label: "Móvil" },
    { value: "empresa", label: "Empresa" },
    { value: "cargo", label: "Cargo" },
    { value: "ciudad", label: "Ciudad" },
    { value: "pais", label: "País" },
    { value: "web", label: "Sitio web" },
    { value: "etiquetas", label: "Etiquetas" },
    { value: "origen", label: "Origen" },
    { value: "igual", label: "Dejar con su nombre" },
    { value: "no", label: "No incluir" },
];
export const CRMS = {
    hubspot: { nombre: "HubSpot", columnas: { nombre: "First Name", apellido: "Last Name", correo: "Email", telefono: "Phone Number", movil: "Mobile Phone Number", empresa: "Company Name", cargo: "Job Title", ciudad: "City", pais: "Country/Region", web: "Website URL", etiquetas: "Tags", origen: "Source" } },
    ghl: { nombre: "GoHighLevel", columnas: { nombre: "First Name", apellido: "Last Name", correo: "Email", telefono: "Phone", movil: "Mobile", empresa: "Business Name", cargo: "Job Title", ciudad: "City", pais: "Country", web: "Website", etiquetas: "Tags", origen: "Source" } },
    zoho: { nombre: "Zoho", columnas: { nombre: "First Name", apellido: "Last Name", correo: "Email", telefono: "Phone", movil: "Mobile", empresa: "Company", cargo: "Title", ciudad: "City", pais: "Country", web: "Website", etiquetas: "Tag", origen: "Lead Source" } },
    active: { nombre: "ActiveCampaign", columnas: { nombre: "First Name", apellido: "Last Name", correo: "Email", telefono: "Phone", movil: "Mobile", empresa: "Account Name", cargo: "Job Title", ciudad: "City", pais: "Country", web: "Website", etiquetas: "Tags", origen: "Source" } },
    generico: { nombre: "Genérico (Excel)", columnas: { nombre: "Nombre", apellido: "Apellido", correo: "Correo", telefono: "Teléfono", movil: "Móvil", empresa: "Empresa", cargo: "Cargo", ciudad: "Ciudad", pais: "País", web: "Sitio web", etiquetas: "Etiquetas", origen: "Origen" } },
};
export const PAISES = [
    ["PE", "Perú +51"], ["AR", "Argentina +54"], ["BO", "Bolivia +591"], ["BR", "Brasil +55"], ["CL", "Chile +56"], ["CO", "Colombia +57"], ["CR", "Costa Rica +506"], ["CU", "Cuba +53"], ["DO", "Rep. Dominicana +1"], ["EC", "Ecuador +593"], ["SV", "El Salvador +503"], ["ES", "España +34"], ["US", "Estados Unidos +1"], ["GT", "Guatemala +502"], ["HN", "Honduras +504"], ["MX", "México +52"], ["NI", "Nicaragua +505"], ["PA", "Panamá +507"], ["PY", "Paraguay +595"], ["PR", "Puerto Rico +1"], ["UY", "Uruguay +598"], ["VE", "Venezuela +58"],
].map(([value, label]) => ({ value: value, label }));
export const OPCIONES = { pais: "PE", unir: "correo", completar: true, nombres: true };
export const plano = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const limpio = (s) => s.normalize("NFC").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim();
const SINONIMOS = [
    ["correo", /^(e ?mail|correo|mail)\b|\b(e ?mail|correo electronico)$/],
    ["movil", /\b(movil|celular|cel|mobile|whatsapp|wsp)\b/],
    ["telefono", /\b(telefono|telf?|phone|fono|tel)\b/],
    ["completo", /^(nombres? y apellidos?|nombre completo|full ?name|name|contacto|cliente|contact name)$/],
    ["apellido", /^(apellidos?|last ?name|surname|apellido (paterno|materno))$/],
    ["nombre", /^(nombres?|first ?name|primer nombre)$/],
    ["empresa", /^(empresa|compania|company( name)?|negocio|business( name)?|razon social|organizacion|account name)$/],
    ["cargo", /^(cargo|puesto|job ?title|title|rol)$/],
    ["ciudad", /^(ciudad|city|distrito)$/],
    ["pais", /^(pais|country( region)?)$/],
    ["web", /^(web|sitio( web)?|pagina( web)?|website( url)?|url)$/],
    ["etiquetas", /^(etiquetas?|tags?)$/],
    ["origen", /^(origen|fuente|source|lead source|canal)$/],
];
/** Qué es cada columna, por su nombre y, si no dice nada, por lo que contiene. Un campo no se repite */
export function detectarCampos({ columnas, filas }) {
    const usados = new Set();
    const elegir = (c) => (usados.has(c) ? "igual" : (usados.add(c), c));
    const porNombre = columnas.map((c) => {
        const k = SINONIMOS.find(([, r]) => r.test(plano(c)))?.[0];
        return k ? elegir(k) : null;
    });
    // «Nombre» sin una columna de apellidos suele traer el nombre entero
    const n = porNombre.indexOf("nombre");
    if (n >= 0 && !usados.has("apellido") && !usados.has("completo")) {
        const v = filas.slice(0, 60).map((f) => limpio(f[n])).filter(Boolean);
        if (v.length && v.filter((x) => x.includes(" ")).length / v.length > 0.6)
            porNombre[n] = "completo";
    }
    return porNombre.map((c, i) => {
        if (c)
            return c;
        const v = filas.slice(0, 60).map((f) => f[i].trim()).filter(Boolean);
        if (v.length && v.filter((x) => CORREO.test(x)).length / v.length > 0.6)
            return elegir("correo");
        return "igual";
    });
}
const CORREO = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i;
const DOMINIOS = {
    "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com", "gamil.com": "gmail.com", "gnail.com": "gmail.com", "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmail.om": "gmail.com", "gmail.es": "gmail.com", "gmaill.com": "gmail.com", "gmail.comm": "gmail.com",
    "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com", "hotmai.com": "hotmail.com", "hotmil.com": "hotmail.com", "hormail.com": "hotmail.com", "hotmail.con": "hotmail.com", "hotmail.co": "hotmail.com", "homail.com": "hotmail.com",
    "outlok.com": "outlook.com", "outloo.com": "outlook.com", "outlook.con": "outlook.com", "outllok.com": "outlook.com",
    "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com", "iclud.com": "icloud.com", "icloud.con": "icloud.com",
};
export function correo(crudo) {
    const s = limpio(crudo);
    if (!s)
        return { valor: "" };
    const trozos = s.split(/[;,\s]+/).map((x) => x.replace(/^mailto:/i, "").replace(/^[<("']+|[>)"'.]+$/g, "").toLowerCase()).filter((x) => x.includes("@"));
    const bueno = trozos.find((x) => CORREO.test(x));
    if (!bueno)
        return { valor: s, error: "Correo no válido" };
    const [local, dominio] = bueno.split("@");
    const bien = DOMINIOS[dominio];
    if (bien)
        return { valor: `${local}@${bien}`, aviso: `Dominio corregido: ${dominio}` };
    if (trozos.length > 1)
        return { valor: bueno, aviso: "Había varios correos: se usa el primero válido" };
    return { valor: bueno };
}
const cacheTel = new Map();
export function telefono(crudo, pais) {
    const s = limpio(crudo);
    if (!s)
        return { valor: "" };
    const k = `${pais}${s}`;
    let r = cacheTel.get(k);
    if (!r) {
        if (cacheTel.size > 50000)
            cacheTel.clear();
        cacheTel.set(k, (r = leerTelefono(s, pais)));
    }
    return r;
}
function leerTelefono(s, pais) {
    if (/^\d(\.\d+)?e\+?\d+$/i.test(s))
        return { valor: s, error: "Excel recortó este número: cópialo otra vez del original" };
    const partes = s.split(/\s*(?:[/;,|]|\s[-–]\s|\by\b|\bo\b)\s*/i).filter((x) => /\d/.test(x));
    for (const [i, p] of partes.entries()) {
        // «00» y «+» = internacional; y muchas listas traen el código del país sin el «+»
        const x = p.replace(/^\D*00(?=[1-9])/, "+");
        let t = parsePhoneNumberFromString(x, pais);
        if (!t?.isValid() && !x.includes("+"))
            t = parsePhoneNumberFromString(`+${x.replace(/\D/g, "")}`);
        if (t?.isValid())
            return { valor: t.number, ...((i || partes.length > 1) && { aviso: "Había varios teléfonos: se usa el primero válido" }) };
    }
    return { valor: s, error: "Teléfono no válido" };
}
const MENORES = new Set(["de", "del", "la", "las", "los", "y", "da", "do", "dos", "von", "van"]);
/** «MARÍA DE LA CRUZ» o «maría de la cruz» → «María de la Cruz». Si ya mezcla mayúsculas, no se toca */
export function capital(s) {
    if (s !== s.toUpperCase() && s !== s.toLowerCase())
        return s;
    return s.toLowerCase().split(" ").map((p, i) => (i && MENORES.has(p) ? p : p.replace(/(^|[-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()))).join(" ");
}
/** Separa nombre y apellidos: 4 palabras = 2 y 2; 3 o menos = 1 y el resto. «Pérez, Ana» se da la vuelta */
export function separar(s) {
    const coma = s.split(",").map((x) => x.trim());
    if (coma.length === 2 && coma[0] && coma[1])
        return [coma[1], coma[0]];
    // «de la Cruz» cuenta como una sola palabra
    const p = [];
    let unir = "";
    for (const w of s.split(" ")) {
        if (MENORES.has(w.toLowerCase()) && p.length)
            unir += `${w} `;
        else
            p.push(unir + w), (unir = "");
    }
    if (unir)
        p.push(unir.trim());
    const n = p.length >= 4 ? 2 : 1;
    return [p.slice(0, n).join(" "), p.slice(n).join(" ")];
}
export function columnasDe(columnas, campos, crm) {
    const n = CRMS[crm].columnas;
    const sale = [];
    campos.forEach((c, origen) => {
        if (c === "no")
            return;
        if (c === "completo")
            sale.push({ campo: "nombre", origen, nombre: n.nombre }, { campo: "apellido", origen, nombre: n.apellido });
        else
            sale.push({ campo: c, origen, nombre: c === "igual" ? columnas[origen] : n[c] });
    });
    const vistos = new Set();
    for (const s of sale) {
        const base = s.nombre;
        for (let k = 2; vistos.has(s.nombre.toLowerCase()); k++)
            s.nombre = `${base} ${k}`;
        vistos.add(s.nombre.toLowerCase());
    }
    return sale;
}
export function limpiar(t, campos, crm, o) {
    const columnas = columnasDe(t.columnas, campos, crm);
    const iCorreo = columnas.findIndex((c) => c.campo === "correo");
    const iTels = columnas.flatMap((c, i) => (c.campo === "telefono" || c.campo === "movil" ? [i] : []));
    const filas = t.filas.map((f, i) => {
        const celdas = columnas.map(({ campo, origen }) => {
            const v = limpio(f[origen] ?? "");
            if (campo === "correo")
                return correo(v);
            if (campo === "telefono" || campo === "movil")
                return telefono(v, o.pais);
            const completo = campos[origen] === "completo";
            const s = completo ? separar(v)[campo === "nombre" ? 0 : 1] : v;
            return { valor: o.nombres && (campo === "nombre" || campo === "apellido") ? capital(s) : s };
        });
        const errores = [...new Set(celdas.flatMap((c) => (c.error ? [c.error] : [])))];
        const contacto = [iCorreo, ...iTels].some((k) => k >= 0 && celdas[k].valor && !celdas[k].error);
        const motivo = errores.length ? errores.join(" · ") : contacto ? undefined : "Sin correo ni teléfono";
        return { i, celdas, estado: motivo ? "revisar" : "lista", motivo };
    });
    // Repetidos: grupos por correo y/o teléfono; se conserva la primera fila buena de cada grupo
    if (o.unir !== "no") {
        const padre = filas.map((_, i) => i);
        const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
        const juntar = (a, b) => {
            const [x, y] = [raiz(a), raiz(b)];
            if (x !== y)
                padre[Math.max(x, y)] = Math.min(x, y);
        };
        const mail = (f) => (iCorreo >= 0 && !f.celdas[iCorreo].error ? f.celdas[iCorreo].valor : "");
        const tels = (f) => [...new Set(iTels.filter((k) => !f.celdas[k].error).map((k) => f.celdas[k].valor))].filter(Boolean);
        if (o.unir !== "telefono") {
            const m = new Map();
            for (const f of filas) {
                const c = mail(f);
                if (c)
                    m.has(c) ? juntar(m.get(c), f.i) : m.set(c, f.i);
            }
        }
        const porTel = new Map();
        for (const f of filas)
            for (const x of tels(f))
                porTel.has(x) ? porTel.get(x).push(f) : porTel.set(x, [f]);
        for (const g of porTel.values()) {
            if (o.unir !== "correo")
                g.forEach((f) => juntar(g[0].i, f.i));
            else {
                // Mismo teléfono con correos distintos = personas distintas (una central, una familia).
                // Las filas sin correo se unen solo si está claro con quién
                const con = g.filter(mail);
                const sin = g.filter((f) => !mail(f));
                const correos = new Set(con.map(mail));
                if (correos.size <= 1)
                    sin.forEach((f) => juntar((con[0] ?? sin[0]).i, f.i));
                else
                    sin.forEach((f) => juntar(sin[0].i, f.i));
            }
        }
        const grupos = new Map();
        for (const f of filas) {
            const r = raiz(f.i);
            grupos.has(r) ? grupos.get(r).push(f) : grupos.set(r, [f]);
        }
        for (const g of grupos.values()) {
            if (g.length < 2)
                continue;
            const queda = g.find((f) => f.estado === "lista") ?? g[0];
            for (const f of g) {
                if (f === queda)
                    continue;
                if (o.completar)
                    queda.celdas = queda.celdas.map((c, k) => (!c.valor && f.celdas[k].valor && !f.celdas[k].error ? { valor: f.celdas[k].valor, aviso: `Completado con la fila ${f.i + 2}` } : c));
                f.estado = "duplicada";
                f.de = queda.i;
                f.motivo = `Repetida de la fila ${queda.i + 2}`;
            }
        }
    }
    const cuenta = (e) => filas.filter((f) => f.estado === e).length;
    return { columnas, filas, listas: cuenta("lista"), revisar: cuenta("revisar"), duplicadas: cuenta("duplicada"), avisos: filas.filter((f) => f.estado === "lista" && f.celdas.some((c) => c.aviso)).length };
}
export const exportar = (r, estado) => ({
    columnas: [...r.columnas.map((c) => c.nombre), ...(estado === "lista" ? [] : ["Motivo"])],
    filas: r.filas.filter((f) => f.estado === estado).map((f) => [...f.celdas.map((c) => c.valor), ...(estado === "lista" ? [] : [f.motivo ?? ""])]),
});
