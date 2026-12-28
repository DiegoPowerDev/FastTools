"use client";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import io from "socket.io-client";
import toast from "react-hot-toast";
import styles from "../style.module.css";

const MAX_LOGS = 500;
const MAX_HISTORY = 20;

// ws:// y wss:// → WebSocket nativo; http(s):// → Socket.IO
const protocolOf = (url) => (/^wss?:\/\//i.test(url.trim()) ? "ws" : "socketio");

const KIND = {
  in: { tag: "ENT", color: "#4ade80" },
  out: { tag: "SAL", color: "#60a5fa" },
  sys: { tag: "SYS", color: "#a1a1aa" },
  err: { tag: "ERR", color: "#f87171" },
};

const time = () => {
  const d = new Date();
  return `${d.toLocaleTimeString([], { hour12: false })}.${String(d.getMilliseconds()).padStart(3, "0")}`;
};

const pretty = (data) => {
  if (typeof data !== "string") return JSON.stringify(data, null, 2);
  try {
    return JSON.stringify(JSON.parse(data), null, 2);
  } catch {
    return data;
  }
};

export default function Websocket({ theme, textTheme, socketApi, setsocketApi }) {
  const [message, setMessage] = useState("");
  const [event, setEvent] = useState("message");
  const [logs, setLogs] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | connecting | open
  const [history, setHistory] = useState([]);
  const historyIdx = useRef(-1);
  const connRef = useRef(null); // { type, socket }
  const logsRef = useRef(null);

  const protocol = protocolOf(socketApi || "");

  const addLog = (kind, text, label) =>
    setLogs((prev) => [...prev, { id: Math.random(), t: time(), kind, text, label }].slice(-MAX_LOGS));

  useEffect(() => {
    const el = logsRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  const close = () => {
    const c = connRef.current;
    connRef.current = null;
    if (!c) return;
    if (c.type === "ws") {
      c.socket.onopen = c.socket.onclose = c.socket.onerror = c.socket.onmessage = null;
      c.socket.close();
    } else {
      c.socket.removeAllListeners();
      c.socket.disconnect();
    }
  };

  useEffect(() => close, []);

  const connect = () => {
    const url = (socketApi || "").trim();
    if (!url) return toast.error("Escribe la URL del servidor");
    close();
    setStatus("connecting");
    addLog("sys", `Conectando a ${url} (${protocol === "ws" ? "WebSocket" : "Socket.IO"})…`);

    try {
      if (protocol === "ws") {
        const ws = new WebSocket(url);
        connRef.current = { type: "ws", socket: ws };
        ws.onopen = () => {
          setStatus("open");
          addLog("sys", `Conectado${ws.protocol ? ` · subprotocolo ${ws.protocol}` : ""}`);
        };
        ws.onmessage = (e) => {
          const data = e.data instanceof Blob ? `[binario ${e.data.size} bytes]` : e.data;
          addLog("in", pretty(data));
        };
        ws.onerror = () => addLog("err", "Error de conexión (revisa la URL y que el servidor acepte WebSockets)");
        ws.onclose = (e) => {
          setStatus("idle");
          connRef.current = null;
          addLog("sys", `Cerrado · código ${e.code}${e.reason ? ` · ${e.reason}` : ""}`);
        };
      } else {
        const s = io(url, {
          transports: ["websocket", "polling"],
          reconnectionAttempts: 3,
          reconnectionDelay: 1000,
          timeout: 10000,
        });
        connRef.current = { type: "socketio", socket: s };
        s.on("connect", () => {
          setStatus("open");
          addLog("sys", `Conectado · id ${s.id}`);
        });
        s.on("connect_error", (err) => {
          addLog("err", `Error de conexión: ${err.message}`);
          if (!s.active) setStatus("idle");
        });
        s.on("disconnect", (reason) => {
          setStatus("idle");
          addLog("sys", `Desconectado: ${reason}`);
        });
        s.onAny((ev, ...args) => addLog("in", args.map(pretty).join("\n"), ev));
      }
    } catch (e) {
      setStatus("idle");
      addLog("err", `No se pudo conectar: ${e.message}`);
    }
  };

  const disconnect = () => {
    close();
    setStatus("idle");
    addLog("sys", "Desconectado manualmente");
  };

  const send = () => {
    const c = connRef.current;
    if (!c || status !== "open" || !message.trim()) return;
    try {
      if (c.type === "ws") {
        c.socket.send(message);
        addLog("out", pretty(message));
      } else {
        let payload = message;
        try {
          payload = JSON.parse(message);
        } catch {
          // texto plano
        }
        c.socket.emit(event || "message", payload);
        addLog("out", pretty(payload), event || "message");
      }
      setHistory((h) => [message, ...h.filter((m) => m !== message)].slice(0, MAX_HISTORY));
      historyIdx.current = -1;
      setMessage("");
    } catch (e) {
      addLog("err", `Error al enviar: ${e.message}`);
    }
  };

  const onMessageKey = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      send();
    } else if (e.key === "ArrowUp" && history.length) {
      e.preventDefault();
      historyIdx.current = Math.min(historyIdx.current + 1, history.length - 1);
      setMessage(history[historyIdx.current]);
    } else if (e.key === "ArrowDown" && historyIdx.current >= 0) {
      e.preventDefault();
      historyIdx.current -= 1;
      setMessage(historyIdx.current >= 0 ? history[historyIdx.current] : "");
    }
  };

  const copyLog = async () => {
    const text = logs.map((l) => `[${l.t}] ${KIND[l.kind].tag}${l.label ? ` ${l.label}` : ""} ${l.text}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Registro copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const open = status === "open";
  const field = { border: `1px solid ${textTheme}90`, backgroundColor: theme, color: textTheme };
  const counts = logs.reduce((a, l) => ({ ...a, [l.kind]: (a[l.kind] || 0) + 1 }), {});

  return (
    <div style={{ color: textTheme, backgroundColor: `${theme}90` }} className="w-full flex-1 min-h-0 flex flex-col gap-3 p-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            placeholder="wss://echo.websocket.org  ·  http://localhost:3010"
            aria-label="URL del servidor"
            value={socketApi}
            style={field}
            onChange={(e) => setsocketApi(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !open && connect()}
            disabled={status !== "idle"}
            className="pr-24 font-mono text-sm"
          />
          <span
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] font-bold"
            style={{ backgroundColor: textTheme, color: theme }}
            title="Se detecta por la URL: ws:// o wss:// usan WebSocket nativo, http(s):// usa Socket.IO"
          >
            {protocol === "ws" ? "WEBSOCKET" : "SOCKET.IO"}
          </span>
        </div>
        {status === "idle" ? (
          <Button className="font-bold" style={{ color: theme, backgroundColor: textTheme }} onClick={connect}>
            CONECTAR
          </Button>
        ) : (
          <Button className="font-bold" variant="destructive" onClick={disconnect}>
            {status === "connecting" ? "CANCELAR" : "DESCONECTAR"}
          </Button>
        )}
      </div>

      <div className="flex gap-2">
        {protocol === "socketio" && (
          <Input
            placeholder="event"
            aria-label="Nombre del evento"
            value={event}
            style={field}
            onChange={(e) => setEvent(e.target.value)}
            disabled={!open}
            className="w-32 font-mono text-sm"
          />
        )}
        <Input
          placeholder={open ? "Mensaje (texto o JSON) · ↑ historial" : "Conéctate primero"}
          aria-label="Mensaje"
          value={message}
          style={field}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={onMessageKey}
          disabled={!open}
          className="flex-1 font-mono text-sm"
        />
        <Button className="font-bold" style={{ color: theme, backgroundColor: textTheme }} onClick={send} disabled={!open || !message.trim()}>
          ENVIAR
        </Button>
      </div>

      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: open ? "#4ade80" : status === "connecting" ? "#facc15" : "#f87171" }}
          />
          <span>{open ? "Conectado" : status === "connecting" ? "Conectando…" : "Desconectado"}</span>
          {logs.length > 0 && (
            <span className="text-ft-ink/40">
              · {counts.in || 0} recibidos · {counts.out || 0} enviados
            </span>
          )}
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={copyLog} disabled={!logs.length} className="rounded-[3px] px-2 py-1 hover:bg-white/10 disabled:opacity-30">
            COPIAR
          </button>
          <button type="button" onClick={() => setLogs([])} disabled={!logs.length} className="rounded-[3px] px-2 py-1 hover:bg-white/10 disabled:opacity-30">
            LIMPIAR
          </button>
        </div>
      </div>

      <div
        ref={logsRef}
        style={{ "--theme": textTheme, border: `1px solid ${textTheme}50` }}
        className={`min-h-[200px] flex-1 overflow-y-auto rounded-[4px] bg-black/60 p-2 font-mono text-xs ${styles.scrollContainer}`}
      >
        {logs.length === 0 ? (
          <p className="p-1 text-ft-ink/40">
            Prueba <span className="text-ft-ink/70">wss://echo.websocket.org</span> : todo lo que envíes vuelve.
          </p>
        ) : (
          logs.map((l) => (
            <div key={l.id} className="flex gap-2 border-b border-white/5 py-1">
              <span className="shrink-0 text-ft-ink/30">{l.t}</span>
              <span className="w-8 shrink-0 font-bold" style={{ color: KIND[l.kind].color }}>
                {KIND[l.kind].tag}
              </span>
              <div className="min-w-0 flex-1">
                {l.label && <span className="mr-2 rounded-[2px] bg-white/10 px-1 text-ft-ink/70">{l.label}</span>}
                <span className="whitespace-pre-wrap break-words text-ft-ink/85">{l.text}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
