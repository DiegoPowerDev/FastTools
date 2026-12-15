import { safeFetch } from "@/lib/safeUrl";
import { NextResponse } from "next/server";

// Cabeceras que no aportan al usuario o que exponen detalles internos del proxy
const HIDDEN_HEADERS = new Set(["set-cookie", "transfer-encoding", "connection"]);

export async function POST(request) {
  try {
    const { url, method, headers, body } = await request.json();

    const options = {
      method: method || "GET",
      headers: headers || {},
    };

    if (body !== undefined && body !== null && method !== "GET" && method !== "HEAD") {
      options.body = typeof body === "string" ? body : JSON.stringify(body);
      if (!Object.keys(options.headers).some((h) => h.toLowerCase() === "content-type")) {
        options.headers["Content-Type"] = "application/json";
      }
    }

    const started = performance.now();
    const response = await safeFetch(url, options);
    const text = method === "HEAD" ? "" : await response.text();
    const ms = Math.round(performance.now() - started);

    const contentType = response.headers.get("content-type") || "";
    let data = text;
    if (contentType.includes("json") && text) {
      try {
        data = JSON.parse(text);
      } catch {
        // JSON inválido: se devuelve como texto
      }
    }

    const responseHeaders = {};
    response.headers.forEach((value, key) => {
      if (!HIDDEN_HEADERS.has(key)) responseHeaders[key] = value;
    });

    return NextResponse.json({
      status: response.status,
      statusText: response.statusText,
      ms,
      size: new TextEncoder().encode(text).length,
      contentType,
      headers: responseHeaders,
      data,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 502 });
  }
}
