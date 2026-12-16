// Evaluador aritmético seguro (sin eval / new Function).
// Soporta: + - * / ( ) decimales, menos unario, % como porcentaje (50% = 0.5),
// potencias (^), constantes π y e, y funciones √ log ln.
// Gramática:
//   expr   := term (("+" | "-") term)*
//   term   := factor (("*" | "/") factor)*
//   factor := ("-" | "+") factor | power
//   power  := postfix ("^" factor)?        (asociativa a la derecha: 2^3^2 = 2^9)
//   postfix:= primary "%"*
//   primary:= number | const | fn primary | "(" expr ")"

export class CalcError extends Error {}

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " ") {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      const raw = src.slice(i, j);
      if ((raw.match(/\./g) || []).length > 1 || raw === ".") throw new CalcError("Número inválido");
      tokens.push({ t: "num", v: parseFloat(raw) });
      i = j;
      continue;
    }
    if ("+-*/()%^".includes(c)) {
      tokens.push({ t: c });
      i++;
      continue;
    }
    if (c === "π") {
      tokens.push({ t: "num", v: Math.PI, c: true });
      i++;
      continue;
    }
    if (c === "√") {
      tokens.push({ t: "fn", f: "sqrt" });
      i++;
      continue;
    }
    if (/[a-z]/i.test(c)) {
      let j = i;
      while (j < src.length && /[a-z]/i.test(src[j])) j++;
      const word = src.slice(i, j).toLowerCase();
      if (word === "e") tokens.push({ t: "num", v: Math.E, c: true });
      else if (word === "pi") tokens.push({ t: "num", v: Math.PI, c: true });
      else if (["sqrt", "log", "ln"].includes(word)) tokens.push({ t: "fn", f: word });
      else throw new CalcError(`Función desconocida "${word}"`);
      i = j;
      continue;
    }
    throw new CalcError(`Carácter inesperado "${c}"`);
  }
  // Multiplicación implícita: 2(3) · (1)(2) · 50%(2) → con "*"
  const out = [];
  for (const tok of tokens) {
    const prev = out[out.length - 1];
    const prevEnds = prev && (prev.t === "num" || prev.t === ")" || prev.t === "%");
    const startsValue = tok.t === "(" || tok.t === "fn" || (tok.t === "num" && (prev?.t !== "num" || tok.c || prev.c));
    if (prevEnds && startsValue) out.push({ t: "*" });
    out.push(tok);
  }
  return out;
}

export function evaluate(src) {
  const tokens = tokenize(src);
  let pos = 0;
  const peek = () => tokens[pos]?.t;
  const next = () => tokens[pos++];

  function expr() {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = next().t;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  function term() {
    let v = factor();
    while (peek() === "*" || peek() === "/") {
      const op = next().t;
      const r = factor();
      if (op === "/" && r === 0) throw new CalcError("División entre cero");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function factor() {
    if (peek() === "-") {
      next();
      return -factor();
    }
    if (peek() === "+") {
      next();
      return factor();
    }
    return power();
  }
  function power() {
    const base = postfix();
    if (peek() !== "^") return base;
    next();
    const exp = factor();
    const v = Math.pow(base, exp);
    if (Number.isNaN(v)) throw new CalcError("Potencia no definida");
    return v;
  }
  function postfix() {
    let v = primary();
    while (peek() === "%") {
      next();
      v = v / 100;
    }
    return v;
  }
  function primary() {
    const tok = next();
    if (!tok) throw new CalcError("Incompleto");
    if (tok.t === "num") return tok.v;
    if (tok.t === "fn") {
      const x = postfix();
      if (tok.f === "sqrt") {
        if (x < 0) throw new CalcError("Raíz de un número negativo");
        return Math.sqrt(x);
      }
      if (x <= 0) throw new CalcError("Logaritmo de un número no positivo");
      return tok.f === "log" ? Math.log10(x) : Math.log(x);
    }
    if (tok.t === "(") {
      const v = expr();
      if (next()?.t !== ")") throw new CalcError("Falta )");
      return v;
    }
    throw new CalcError("Incompleto");
  }

  if (!tokens.length) return null;
  const value = expr();
  if (pos < tokens.length) throw new CalcError("Entrada inesperada");
  if (!Number.isFinite(value)) throw new CalcError("Desbordamiento");
  // Quita el ruido de coma flotante (0.1 + 0.2 = 0.3)
  return parseFloat(value.toPrecision(12));
}

// Intenta evaluar cerrando paréntesis abiertos y quitando el operador final,
// para dar resultado "en vivo" mientras se escribe.
export function previewEvaluate(src) {
  let s = src.replace(/[+\-*/(^√]+$/, "").replace(/(log|ln)\(?$/, "");
  const open = (s.match(/\(/g) || []).length - (s.match(/\)/g) || []).length;
  if (open > 0) s += ")".repeat(open);
  try {
    return evaluate(s);
  } catch {
    return null;
  }
}

export function formatNumber(n) {
  if (n === null || n === undefined) return "";
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-6)) return n.toExponential(6);
  return n.toLocaleString("en-US", { maximumFractionDigits: 10 });
}
