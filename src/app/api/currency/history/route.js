// Evolución de un par de monedas (Frankfurter v2, tipos de bancos centrales).
// GET /api/currency/history?from=USD&to=PEN&days=30 → { points: [{ d, r }] }
const FRANKFURTER = "https://api.frankfurter.dev/v2";
const CODE = /^[A-Z]{3}$/;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const from = String(searchParams.get("from") || "").toUpperCase();
  const to = String(searchParams.get("to") || "").toUpperCase();
  const days = Math.min(365, Math.max(7, Number(searchParams.get("days")) || 30));
  if (!CODE.test(from) || !CODE.test(to)) {
    return Response.json({ error: "Moneda no válida" }, { status: 400 });
  }
  if (from === to) return Response.json({ points: [] });

  const start = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  try {
    const res = await fetch(
      `${FRANKFURTER}/rates?from=${start}&base=${from.toLowerCase()}&quotes=${to.toLowerCase()}`,
      { next: { revalidate: 6 * 3600 } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    const points = (Array.isArray(list) ? list : [])
      .filter((x) => x.quote === to && x.rate > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x.date))
      .map((x) => ({ d: x.date, r: x.rate }))
      .sort((a, b) => (a.d < b.d ? -1 : 1));
    return Response.json(
      { points, source: "Frankfurter" },
      { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } }
    );
  } catch (e) {
    console.error("Historial de divisas:", e.message);
    return Response.json({ error: "No se pudo obtener el historial" }, { status: 502 });
  }
}
