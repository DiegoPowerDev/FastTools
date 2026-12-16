// Tipos de cambio de referencia (base USD). Las fuentes publican una vez al
// día; se guardan en caché 1 h en el servidor para no saturarlas.
// Sin clave de API: funciona igual para visitantes y cuentas.
const PRIMARY = "https://open.er-api.com/v6/latest/USD";
const FALLBACK =
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json";
const HOUR = 3600;

const ok = (body) =>
  Response.json(body, {
    headers: { "Cache-Control": `public, s-maxage=${HOUR}, stale-while-revalidate=86400` },
  });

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
  for (const get of [fromPrimary, fromFallback]) {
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
