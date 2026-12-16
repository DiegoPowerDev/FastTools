// Tipos de cambio de referencia (base USD).
// Principal: Frankfurter v2, mezcla de tipos oficiales de bancos centrales
// (para el sol incluye al BCRP); cada banco publica a su hora.
// Respaldo: ExchangeRate-API y fawazahmed0 (una vez al día).
// Se guardan en caché 1 h en el servidor. Sin clave de API.
const FRANKFURTER = "https://api.frankfurter.dev/v2";
const PRIMARY = "https://open.er-api.com/v6/latest/USD";
const FALLBACK =
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json";
const HOUR = 3600;

const ok = (body) =>
  Response.json(body, {
    headers: { "Cache-Control": `public, s-maxage=${HOUR}, stale-while-revalidate=86400` },
  });

// Solo monedas (la fuente también trae criptomonedas y metales)
async function fiatCodes() {
  try {
    const res = await fetch(`${FRANKFURTER}/currencies`, { next: { revalidate: 24 * HOUR } });
    if (!res.ok) return null;
    const list = await res.json();
    return new Set(list.filter((c) => c.type === "currency").map((c) => c.iso_code));
  } catch {
    return null;
  }
}

async function fromFrankfurter() {
  const [res, fiat] = await Promise.all([
    fetch(`${FRANKFURTER}/rates?base=usd`, { next: { revalidate: HOUR } }),
    fiatCodes(),
  ]);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error("Respuesta inválida");
  const rates = { USD: 1 };
  let latest = "";
  for (const { quote, rate, date } of list) {
    if (!/^[A-Z]{3}$/.test(quote) || !(rate > 0)) continue;
    if (fiat ? !fiat.has(quote) : quote.startsWith("X")) continue;
    rates[quote] = rate;
    if (date > latest) latest = date;
  }
  if (!rates.EUR || !rates.PEN) throw new Error("Respuesta incompleta");
  return {
    base: "USD",
    rates,
    // La fuente publica por día (sin hora)
    updated: Date.parse(`${latest}T12:00:00Z`),
    precision: "day",
    source: "Frankfurter",
    sourceUrl: "https://frankfurter.dev",
    history: true,
  };
}

async function fromPrimary() {
  const res = await fetch(PRIMARY, { next: { revalidate: HOUR } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  if (j.result !== "success" || !j.rates) throw new Error("Respuesta inválida");
  return {
    base: "USD",
    rates: j.rates,
    updated: j.time_last_update_unix * 1000,
    next: j.time_next_update_unix * 1000,
    source: "ExchangeRate-API",
    sourceUrl: "https://www.exchangerate-api.com",
  };
}

async function fromFallback() {
  const res = await fetch(FALLBACK, { next: { revalidate: HOUR } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const rates = {};
  // Solo códigos ISO de 3 letras (la fuente también trae criptomonedas)
  for (const [k, v] of Object.entries(j.usd ?? {})) {
    if (/^[a-z]{3}$/.test(k) && Number.isFinite(v) && v > 0) rates[k.toUpperCase()] = v;
  }
  if (!rates.EUR) throw new Error("Respuesta inválida");
  const updated = Date.parse(j.date) || Date.now();
  return {
    base: "USD",
    rates,
    updated,
    next: updated + 24 * HOUR * 1000,
    source: "fawazahmed0/currency-api",
    sourceUrl: "https://github.com/fawazahmed0/exchange-api",
  };
}

export async function GET() {
  for (const get of [fromFrankfurter, fromPrimary, fromFallback]) {
    try {
      return ok(await get());
    } catch (e) {
      console.error("Tipos de cambio:", get.name, e.message);
    }
  }
  return Response.json(
    { error: "No se pudieron obtener los tipos de cambio. Inténtalo más tarde." },
    { status: 502 }
  );
}
