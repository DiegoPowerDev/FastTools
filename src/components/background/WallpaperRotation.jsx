"use client";
// Rotación automática entre los fondos guardados (imágenes y/o videos).
// Solo guarda la lista y el intervalo; qué fondo toca se calcula con la hora,
// así todos los dispositivos muestran el mismo y no hay escrituras periódicas.
import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useFireStore } from "@/store/fireStore";
import { authFetch } from "@/lib/authFetch";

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
      <p className="text-xs opacity-60">
        {r.enabled && pool.length < 2
          ? "Guarda al menos 2 fondos para que haya rotación."
          : "En el móvil solo rotan las imágenes (los videos se muestran en escritorio)."}
      </p>
    </div>
  );
}
