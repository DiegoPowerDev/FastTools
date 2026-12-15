// Convierte el JSON de Adobe Extract (elements[].Path / Text) a Markdown:
// títulos, párrafos, listas y tablas. Pensado para alimentar un RAG.
const clean = (t = "") => t.replace(/\s+/g, " ").trim();

export function extractToMarkdown(json) {
  const elements = Array.isArray(json?.elements) ? json.elements : [];
  const out = [];

  // Tamaño de letra más común = cuerpo del texto. Sirve para detectar
  // títulos en PDF sin etiquetas (la mayoría de los exportados).
  const sizes = new Map();
  for (const el of elements) {
    if (el.Text && el.TextSize && !/\/Table/.test(el.Path || "")) {
      const k = Math.round(el.TextSize);
      sizes.set(k, (sizes.get(k) || 0) + el.Text.length);
    }
  }
  const body = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
  const levelBySize = (el) => {
    if (!body || !el.TextSize || clean(el.Text).length > 120) return 0;
    const r = el.TextSize / body;
    return r >= 1.8 ? 1 : r >= 1.35 ? 2 : r >= 1.15 && el.Font?.weight >= 600 ? 3 : 0;
  };
  let table = null; // { key, rows: Map<row, Map<col, text>> }
  let lastPage = null;

  const flushTable = () => {
    if (!table) return;
    const rows = [...table.rows.entries()].sort((a, b) => a[0] - b[0]);
    const width = Math.max(1, ...rows.map(([, cells]) => Math.max(...cells.keys())));
    const line = (cells) =>
      "| " +
      Array.from({ length: width }, (_, i) =>
        clean(cells.get(i + 1) || "").replace(/\|/g, "\\|")
      ).join(" | ") +
      " |";
    if (rows.length) {
      out.push("");
      out.push(line(rows[0][1]));
      out.push("| " + Array(width).fill("---").join(" | ") + " |");
      rows.slice(1).forEach(([, cells]) => out.push(line(cells)));
      out.push("");
    }
    table = null;
  };

  for (const el of elements) {
    const path = el.Path || "";
    const text = el.Text;
    const tableMatch = path.match(/^(.*?\/Table(?:\[\d+\])?)/);

    if (tableMatch) {
      if (!table || table.key !== tableMatch[1]) {
        flushTable();
        table = { key: tableMatch[1], rows: new Map() };
      }
      if (text == null) continue;
      const rest = path.slice(tableMatch[1].length);
      const row = Number(rest.match(/\/TR(?:\[(\d+)\])?/)?.[1] ?? 1);
      // TH y TD se numeran por separado: la columna es el orden de aparición
      const cellKey = rest.match(/\/T[DH](?:\[\d+\])?/)?.[0] ?? "/TD";
      if (!table.rows.has(row)) table.rows.set(row, new Map());
      if (!table.cols) table.cols = new Map();
      if (!table.cols.has(row)) table.cols.set(row, []);
      const order = table.cols.get(row);
      if (!order.includes(cellKey)) order.push(cellKey);
      const col = order.indexOf(cellKey) + 1;
      const cells = table.rows.get(row);
      cells.set(col, [cells.get(col), text].filter(Boolean).join(" "));
      continue;
    }
    flushTable();
    if (text == null || !clean(text)) continue;

    if (lastPage !== null && el.Page !== undefined && el.Page !== lastPage) {
      out.push("");
      out.push("---");
    }
    if (el.Page !== undefined) lastPage = el.Page;

    const leaf = path.split("/").pop() || "";
    const heading = leaf.match(/^H(\d)/);
    const bySize = heading ? 0 : levelBySize(el);
    if (heading || bySize) {
      const level = heading ? Number(heading[1]) : bySize;
      out.push("");
      out.push(`${"#".repeat(Math.min(6, level))} ${clean(text)}`);
      out.push("");
    } else if (leaf.startsWith("Title")) {
      out.push(`# ${clean(text)}`);
      out.push("");
    } else if (/\/LI/.test(path)) {
      if (leaf.startsWith("Lbl")) continue; // la viñeta ya la pone Markdown
      out.push(`- ${clean(text)}`);
    } else {
      out.push(clean(text));
      out.push("");
    }
  }
  flushTable();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
