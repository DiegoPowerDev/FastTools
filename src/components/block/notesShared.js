// Utilidades compartidas por el explorador de notas y el modo escritura
// Los colores se guardan sin "#" (formato histórico de los datos del usuario)
export const hex = (c, fallback) => {
  if (!c) return fallback;
  const v = String(c).trim().replace(/^#+/, "");
  return /^[0-9a-f]{3,8}$/i.test(v) ? `#${v}` : fallback;
};
export const raw = (c) => String(c || "").trim().replace(/^#+/, "");

export const isFilled = (n) => !!n?.title;

// Inserta sintaxis Markdown alrededor de la selección del textarea
export function wrapSelection(el, before, after = before, placeholder = "texto") {
  const { selectionStart: a, selectionEnd: b, value } = el;
  const sel = value.slice(a, b) || placeholder;
  const next = value.slice(0, a) + before + sel + after + value.slice(b);
  return { next, start: a + before.length, end: a + before.length + sel.length };
}
export const MD_TOOLS = [
  { label: "B", title: "Negrita", run: (el) => wrapSelection(el, "**") },
  { label: "I", title: "Cursiva", run: (el) => wrapSelection(el, "*") },
  { label: "</>", title: "Código en línea", run: (el) => wrapSelection(el, "`", "`", "código") },
  { label: "```", title: "Bloque de código", run: (el) => wrapSelection(el, "\n```js\n", "\n```\n", "// código") },
  { label: "H", title: "Título", run: (el) => wrapSelection(el, "\n## ", "\n", "Título") },
  { label: "•", title: "Lista", run: (el) => wrapSelection(el, "\n- ", "", "elemento") },
  { label: "☐", title: "Lista de tareas", run: (el) => wrapSelection(el, "\n- [ ] ", "", "pendiente") },
];
