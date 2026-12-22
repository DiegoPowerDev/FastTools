"use client";
// Rotación automática entre los fondos guardados (imágenes y/o videos).
// Solo guarda la lista y el intervalo; qué fondo toca se calcula con la hora,
// así todos los dispositivos muestran el mismo y no hay escrituras periódicas.
import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useFireStore } from "@/store/fireStore";
import { authFetch } from "@/lib/authFetch";
import { rotationIndex, rotationPeriod, rotationSlot } from "@/lib/rotation";

const INTERVALS = [
  { value: 5, label: "5 min" },
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 h" },
  { value: 180, label: "3 h" },
  { value: 1440, label: "1 día" },
];
const SOURCES = [
  { value: "all", label: "Todo" },
  { value: "images", label: "Imágenes" },
  { value: "videos", label: "Videos" },
];

async function fetchVideos(uid) {
  const res = await authFetch(`/api/get-background-video/${uid}`);
  if (!res.ok) return [];
  const data = await res.json();
  const list = Array(6).fill("");
  (Array.isArray(data) ? data : []).forEach((e) => {
    const m = e.secure_url?.match(/video(\d)/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 6) list[Number(m[1]) - 1] = e.secure_url;
  });
  return list.filter(Boolean);
}

const pad = (n) => String(n).padStart(2, "0");
const fmtLeft = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  return h ? `${h} h ${pad(Math.floor((s % 3600) / 60))} min` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
};

// Estado en vivo: qué fondo se ve y cuánto falta. Reloj aislado en este
// componente pequeño (solo existe con la configuración abierta).
function RotationStatus({ rotation, items, textTheme, onNext }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const count = items.length;
  const index = rotationIndex(rotationSlot(rotation.minutes, now), rotation.offset, count);
  const left = rotationPeriod(rotation.minutes) - (now % rotationPeriod(rotation.minutes));
  const current = items[index];
  return (
    <div className="flex items-center gap-2 rounded-[3px] px-2 py-1.5 font-mono text-[11px]" style={{ outline: `1px solid ${textTheme}30` }} role="status">
      {current?.type === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={current.url} alt="" className="h-7 w-12 shrink-0 rounded-[2px] object-cover" />
      ) : (
        <span className="flex h-7 w-12 shrink-0 items-center justify-center rounded-[2px] bg-white/10 text-[9px] uppercase">video</span>
      )}
      <span className="min-w-0 flex-1">
        Ahora: fondo {index + 1} de {count} · cambia en <b className="tabular-nums">{fmtLeft(left)}</b>
      </span>
      <button
        type="button"
        onClick={onNext}
        className="shrink-0 rounded-[3px] px-2 py-1 font-bold uppercase hover:bg-white/10"
        style={{ outline: `1px solid ${textTheme}50` }}
      >
        Siguiente
      </button>
    </div>
  );
}

export default function WallpaperRotation({ uid, images, theme, textTheme }) {
  const { rotation, setRotation } = useFireStore(
    useShallow((s) => ({ rotation: s.rotation, setRotation: s.setRotation }))
  );
  const [videos, setVideos] = useState(null);
  const r = rotation ?? { enabled: false, minutes: 30, source: "all", items: [] };

  useEffect(() => {
    if (!uid || videos) return;
    fetchVideos(uid).then(setVideos).catch(() => setVideos([]));
  }, [uid, videos]);

  const pool = useMemo(() => {
    const imgs = (images || []).filter(Boolean).map((url) => ({ type: "image", url }));
    const vids = (videos || []).map((url) => ({ type: "video", url }));
    return r.source === "images" ? imgs : r.source === "videos" ? vids : [...imgs, ...vids];
  }, [images, videos, r.source]);

  // Mantener la lista al día cuando se suben o cambian fondos
  const loaded = videos !== null && (images || []).length > 0;
  useEffect(() => {
    if (!r.enabled || !loaded) return;
    if (JSON.stringify(pool) !== JSON.stringify(r.items ?? [])) setRotation({ items: pool });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, r.enabled, loaded]);

  const chip = (active) =>
    active ? { backgroundColor: textTheme, color: theme } : { color: textTheme, outline: `1px solid ${textTheme}40` };

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="ft-section-label w-full !mb-0">Rotación de fondos</div>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          aria-pressed={!!r.enabled}
          onClick={() => setRotation({ enabled: !r.enabled, items: pool })}
          style={chip(r.enabled)}
          className="rounded-[3px] px-2 py-1 font-mono text-xs font-bold uppercase"
        >
          {r.enabled ? "Activada" : "Desactivada"}
        </button>
        <span className="mx-1 font-mono text-[11px] opacity-60">{pool.length} fondos</span>
        {SOURCES.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => setRotation({ source: o.value })}
            style={chip(r.source === o.value)}
            className="rounded-[3px] px-2 py-1 font-mono text-xs"
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 font-mono text-[11px] opacity-60">Cambiar cada</span>
        {INTERVALS.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => setRotation({ minutes: o.value })}
            style={chip(r.minutes === o.value)}
            className="rounded-[3px] px-2 py-1 font-mono text-xs"
          >
            {o.label}
          </button>
        ))}
      </div>
      {r.enabled && (r.items?.length ?? 0) >= 2 && (
        <RotationStatus
          rotation={r}
          items={r.items}
          textTheme={textTheme}
          onNext={() => setRotation({ offset: (Number(r.offset) || 0) + 1 })}
        />
      )}
      <p className="text-xs opacity-60">
        {r.enabled && pool.length < 2
          ? "Guarda al menos 2 fondos para que haya rotación."
          : "En el móvil solo rotan las imágenes (los videos se muestran en escritorio)."}
      </p>
    </div>
  );
}
