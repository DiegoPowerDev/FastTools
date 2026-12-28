"use client";
// Renderizador de Markdown ligero y seguro: genera elementos React (nunca
// innerHTML), así una nota no puede inyectar HTML ni scripts.
// Soporta: títulos, negrita, cursiva, tachado, `código`, bloques ``` con
// resaltado, listas (- / 1. / [ ] [x]), citas, separadores, tablas y enlaces.
import { Fragment, useState } from "react";
import { Check, Copy } from "lucide-react";

/* ---------- Resaltado de código (genérico: JS/TS, Python, JSON, SQL, bash, CSS) ---------- */
const KEYWORDS = new Set(
  (
    "const let var function return if else for while do switch case break continue new class extends " +
    "import from export default async await try catch finally throw typeof instanceof in of this super " +
    "null undefined true false def elif lambda pass None True False and or not is with as yield " +
    "select insert update delete where join left right inner outer on group by order limit create table " +
    "into values set drop alter public private protected static interface type enum implements package " +
    "fn pub mut impl struct use mod match echo then fi done esac local"
  ).split(" ")
);
const TOKEN_RE =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|--[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;

function highlight(code, lang) {
  const out = [];
  let last = 0;
  let m;
  const hashComments = /^(py|python|sh|bash|shell|zsh|yaml|yml|rb|ruby|toml|ini|dockerfile)$/i.test(lang || "");
  const dashComments = /^(sql|lua|hs)$/i.test(lang || "");
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(code))) {
    const [text, comment, str, num, word] = m;
    let cls = null;
    if (comment) {
      const isHash = comment.startsWith("#");
      const isDash = comment.startsWith("--");
      if ((isHash && !hashComments) || (isDash && !dashComments)) {
        // No es comentario en este lenguaje: dejar que se tokenice el resto
        TOKEN_RE.lastIndex = m.index + 1;
        continue;
      }
      cls = "text-ft-muted italic";
    } else if (str) cls = "text-ft-accent2";
    else if (num) cls = "text-amber-300";
    else if (word && KEYWORDS.has(lang === "sql" ? word.toLowerCase() : word)) cls = "text-fuchsia-300 font-semibold";
    else if (word && code[m.index + word.length] === "(") cls = "text-sky-300";
    if (!cls) continue;
    if (m.index > last) out.push(code.slice(last, m.index));
    out.push(
      <span key={m.index} className={cls}>
        {text}
      </span>
    );
    last = m.index + text.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

function CodeBlock({ code, lang }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {}
  };
  return (
    <div className="group/code relative my-2 overflow-hidden rounded-[4px] border border-white/10 bg-black/70">
      <div className="flex items-center justify-between border-b border-white/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest opacity-60">
        <span>{lang || "código"}</span>
        <button type="button" onClick={copy} aria-label="Copiar código" className="flex items-center gap-1 hover:opacity-100">
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <pre className="overflow-x-auto p-2 font-mono text-[12px] leading-relaxed text-ft-ink/90">
        <code>{highlight(code, lang)}</code>
      </pre>
    </div>
  );
}

/* ---------- En línea ---------- */
const INLINE_RE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*|(?<!\w)__[^_\n]+__(?!\w))|(~~[^~\n]+~~)|(\*[^*\s][^*\n]*\*|(?<!\w)_[^_\n]+_(?!\w))|(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'")\]])/g;

function Inline({ text, color }) {
  const out = [];
  let last = 0;
  let m;
  INLINE_RE.lastIndex = 0;
  while ((m = INLINE_RE.exec(text))) {
    const [all, code, bold, strike, italic, link, url] = m;
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = m.index;
    if (code) out.push(<code key={k} className="rounded bg-black/60 px-1 py-px font-mono text-[0.9em]">{code.slice(1, -1)}</code>);
    else if (bold) out.push(<strong key={k}><Inline text={bold.slice(2, -2)} color={color} /></strong>);
    else if (strike) out.push(<del key={k} className="opacity-70"><Inline text={strike.slice(2, -2)} color={color} /></del>);
    else if (italic) out.push(<em key={k}><Inline text={italic.slice(1, -1)} color={color} /></em>);
    else if (link) {
      const [, label, href] = link.match(/^\[([^\]]+)\]\((.+)\)$/);
      out.push(
        <a key={k} href={href} target="_blank" rel="noopener noreferrer" style={{ color }} className="underline underline-offset-2 hover:opacity-80">
          {label}
        </a>
      );
    } else if (url) {
      out.push(
        <a key={k} href={url} target="_blank" rel="noopener noreferrer" style={{ color }} className="underline underline-offset-2 break-all hover:opacity-80">
          {url}
        </a>
      );
    } else out.push(all);
    last = k + all.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

/* ---------- Bloques ---------- */
function parseBlocks(src) {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^\s*```\s*([\w+#-]*)/);
    if (fence) {
      const body = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
      i++;
      blocks.push({ type: "code", lang: fence[1].toLowerCase(), text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      blocks.push({ type: "h", level: h[1].length, text: h[2] });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push({ type: "quote", text: body.join("\n") });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || "")) {
      const row = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = row(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(row(lines[i++]));
      blocks.push({ type: "table", head, rows });
      continue;
    }
    const li = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m || /\d/.test(m[2]) !== ordered) break;
        const task = m[3].match(/^\[([ xX])\]\s+(.*)$/);
        items.push({
          indent: Math.floor(m[1].replace(/\t/g, "  ").length / 2),
          text: task ? task[2] : m[3],
          check: task ? task[1].toLowerCase() === "x" : null,
        });
        i++;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }
    const body = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(```|#{1,6}\s|>|([-*+]|\d+[.)])\s)/.test(lines[i])
    )
      body.push(lines[i++]);
    if (!body.length) body.push(lines[i++]);
    blocks.push({ type: "p", text: body.join("\n") });
  }
  return blocks;
}

const H_CLASS = ["text-xl font-extrabold uppercase", "text-lg font-bold", "text-base font-bold", "text-sm font-bold", "text-sm font-semibold", "text-xs font-semibold uppercase"];

export default function Markdown({ text, color }) {
  const blocks = parseBlocks(text || "");
  return (
    <div className="flex flex-col gap-2 break-words text-ft-ink">
      {blocks.map((b, k) => {
        switch (b.type) {
          case "code":
            return <CodeBlock key={k} code={b.text} lang={b.lang} />;
          case "h":
            return (
              <div key={k} role="heading" aria-level={b.level} className={`${H_CLASS[b.level - 1]} mt-1`} style={{ color }}>
                <Inline text={b.text} color={color} />
              </div>
            );
          case "hr":
            return <hr key={k} className="border-ft-ink/15" />;
          case "quote":
            return (
              <blockquote key={k} style={{ borderColor: color }} className="border-l-2 pl-3 opacity-80 whitespace-pre-wrap">
                <Inline text={b.text} color={color} />
              </blockquote>
            );
          case "table":
            return (
              <div key={k} className="overflow-x-auto">
                <table className="w-full border-collapse font-mono text-xs">
                  <thead>
                    <tr>
                      {b.head.map((c, j) => (
                        <th key={j} className="border border-white/15 bg-black/40 px-2 py-1 text-left">
                          <Inline text={c} color={color} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, j) => (
                          <td key={j} className="border border-white/10 px-2 py-1">
                            <Inline text={c} color={color} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={k} className={b.ordered ? "list-decimal pl-5" : "pl-1"}>
                {b.items.map((it, j) => (
                  <li key={j} style={{ marginLeft: it.indent * 16 }} className={b.ordered ? "" : "flex gap-2"}>
                    {!b.ordered &&
                      (it.check === null ? (
                        <span aria-hidden className="mt-[0.55em] h-1.5 w-1.5 shrink-0 -skew-x-12" style={{ backgroundColor: color }} />
                      ) : (
                        <span
                          aria-label={it.check ? "Hecho" : "Pendiente"}
                          style={{ borderColor: color, backgroundColor: it.check ? color : "transparent" }}
                          className="mt-[0.3em] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] border"
                        >
                          {it.check && <Check className="h-3 w-3 text-black" strokeWidth={3} />}
                        </span>
                      ))}
                    <span className={it.check ? "line-through opacity-60" : ""}>
                      <Inline text={it.text} color={color} />
                    </span>
                  </li>
                ))}
              </Tag>
            );
          }
          default:
            return (
              <p key={k} className="whitespace-pre-wrap">
                {b.text.split("\n").map((l, j, arr) => (
                  <Fragment key={j}>
                    <Inline text={l} color={color} />
                    {j < arr.length - 1 && "\n"}
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}

// Texto plano de una línea de Markdown (para vistas previas)
export const stripMarkdown = (line = "") =>
  line
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+[.)])\s+/, "")
    .replace(/^\[[ xX]\]\s+/, "")
    .replace(/[*_~`]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^```.*$/, "");

