// Evolución de un par de monedas (Frankfurter v2, tipos de bancos centrales).
// GET /api/currency/history?from=USD&to=PEN&days=30 → { points: [{ d, r }] }
// GET /api/currency/history?from=USD&quotes=EUR,PEN&days=365 → { series: { EUR: [{ d, r }], … } }
const FRANKFURTER = "https://api.frankfurter.dev/v2";
const CODE = /^[A-Z]{3}$/;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const from = String(searchParams.get("from") || "").toUpperCase();
  const quotes = searchParams.get("quotes");
  const list = quotes
    ? [...new Set(String(quotes).toUpperCase().split(",").map((c) => c.trim()))].filter((c) => c && c !== from)
    : [String(searchParams.get("to") || "").toUpperCase()];
  const to = list[0];
  const days = Math.min(1825, Math.max(7, Number(searchParams.get("days")) || 30));
  if (!CODE.test(from) || list.length > 16 || !list.every((c) => CODE.test(c))) {
    return Response.json({ error: "Moneda no válida" }, { status: 400 });
  }
  if (!quotes && from === to) return Response.json({ points: [] });
  if (quotes && !list.length) return Response.json({ series: {} });

  const start = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  try {
    const res = await fetch(
      `${FRANKFURTER}/rates?from=${start}&base=${from.toLowerCase()}&quotes=${list.map((c) => c.toLowerCase()).join(",")}`,
      { next: { revalidate: 6 * 3600 } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    const seriesOf = (code) =>
      (Array.isArray(rows) ? rows : [])
        .filter((x) => x.quote === code && x.rate > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x.date))
        .map((x) => ({ d: x.date, r: x.rate }))
        .sort((a, b) => (a.d < b.d ? -1 : 1));
    const body = quotes
      ? { series: Object.fromEntries(list.map((c) => [c, seriesOf(c)])), source: "Frankfurter" }
      : { points: seriesOf(to), source: "Frankfurter" };
    return Response.json(
      body,
      { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } }
    );
  } catch (e) {
    console.error("Historial de divisas:", e.message);
    return Response.json({ error: "No se pudo obtener el historial" }, { status: 502 });
  }
}
