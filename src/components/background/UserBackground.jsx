"use client";

import { useFireStore } from "@/store/fireStore";
import { useShallow } from "zustand/react/shallow";
import { useState, useEffect, useMemo, useRef } from "react";
import { useIsMobile } from "@/hooks/useIsMobile";
import { rotationIndex, rotationPeriod } from "@/lib/rotation";

// Optimiza URLs de Cloudinary (los videos de R2 se sirven tal cual)
function getOptimizedVideoUrl(url, isMobile) {
  if (!url || !url.includes("cloudinary.com")) return url;
  const transformations = isMobile
    ? "q_auto:low,w_800,c_scale,f_auto"
    : "q_auto:eco,w_1920,c_scale,f_auto";
  return url.replace("/upload/", `/upload/${transformations}/`);
}

function BackgroundVideo({ src, onFail }) {
  const videoRef = useRef(null);
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);

  // Pausa el video cuando la pestaña no se ve (otra pestaña, ventana
  // minimizada): deja de decodificar fotogramas y libera CPU/GPU.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onVisibility = () => {
      if (document.hidden) video.pause();
      else video.play().catch(() => {});
    };
    // Tareas pesadas (p. ej. quitar fondo con IA): pausar mientras duran
    let heavy = false;
    const onHeavy = (e) => {
      heavy = !!e.detail;
      if (heavy) video.pause();
      else if (!document.hidden) video.play().catch(() => {});
    };
    const onVisibilityGuarded = () => {
      if (!heavy) onVisibility();
    };
    document.addEventListener("visibilitychange", onVisibilityGuarded);
    window.addEventListener("ft:heavy-task", onHeavy);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityGuarded);
      window.removeEventListener("ft:heavy-task", onHeavy);
    };
  }, [src]);

  return (
    <div className="fixed inset-0 -z-10 pointer-events-none select-none overflow-hidden bg-black">
      <video
        ref={videoRef}
        key={src}
        src={src}
        // Sin filtros CSS (antes saturate-200): un filtro sobre un video a
        // pantalla completa se recalcula en la GPU en cada fotograma.
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
          isVideoLoaded ? "opacity-100" : "opacity-0"
        }`}
        autoPlay
        loop
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload="auto"
        onLoadedData={() => setIsVideoLoaded(true)}
        onError={(e) => {
          console.error("Video load error:", e);
          setIsVideoLoaded(true);
          onFail?.();
        }}
      />
    </div>
  );
}

// Índice del fondo que toca según la hora (mismo en todos los dispositivos).
// Solo re-renderiza este componente pequeño al cambiar de turno.
// Además de un temporizador hasta el próximo cambio, se recalcula al volver a
// la pestaña y cada minuto: los navegadores congelan los temporizadores de las
// pestañas en segundo plano o con el equipo suspendido, y entonces el fondo se
// quedaba fijo. setSlot con el mismo valor no vuelve a renderizar nada.
function useRotationSlot(minutes, count) {
  const period = rotationPeriod(minutes);
  const [slot, setSlot] = useState(() => Math.floor(Date.now() / period));
  useEffect(() => {
    if (count < 2) return;
    let timer;
    const sync = () => setSlot(Math.floor(Date.now() / period));
    const arm = () => {
      clearTimeout(timer);
      const wait = period - (Date.now() % period) + 50;
      timer = setTimeout(() => {
        sync();
        arm();
      }, wait);
    };
    const wake = () => {
      if (document.hidden) return;
      sync();
      arm();
    };
    sync();
    arm();
    const check = setInterval(sync, 60_000);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      clearTimeout(timer);
      clearInterval(check);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [period, count]);
  return slot;
}

export default function UserBackgroundImage() {
  const { background, mobileBackground, backgroundType, rotation } = useFireStore(
    useShallow((s) => ({
      background: s.background,
      mobileBackground: s.mobileBackground,
      backgroundType: s.backgroundType,
      rotation: s.rotation,
    }))
  );
  const isMobile = useIsMobile();

  // Fondos que fallaron al cargar (borrados o caídos): se saltan
  const [failed, setFailed] = useState(() => new Set());
  const markFailed = (url) => setFailed((f) => (f.has(url) ? f : new Set(f).add(url)));

  // Rotación: en móvil solo imágenes
  const items = useMemo(() => {
    if (!rotation?.enabled) return [];
    const list = Array.isArray(rotation.items) ? rotation.items : [];
    return list.filter((i) => i?.url && !failed.has(i.url) && (!isMobile || i.type === "image"));
  }, [rotation, isMobile, failed]);
  const slot = useRotationSlot(rotation?.minutes, items.length);
  const rotated = items.length >= 2 ? items[rotationIndex(slot, rotation?.offset, items.length)] : null;

  if (rotated) {
    if (rotated.type === "video") {
      return <BackgroundVideo src={getOptimizedVideoUrl(rotated.url, false)} onFail={() => markFailed(rotated.url)} />;
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={rotated.url}
        src={rotated.url}
        alt=""
        decoding="async"
        onError={() => markFailed(rotated.url)}
        className="fixed inset-0 w-full max-w-screen h-full object-cover -z-10 select-none pointer-events-none"
      />
    );
  }

  // 1. Video de fondo (solo escritorio; en móvil se usa la imagen)
  if (backgroundType === "video" && background && !isMobile) {
    return <BackgroundVideo src={getOptimizedVideoUrl(background, false)} />;
  }

  // 2. Imagen de fondo. En móvil siempre imagen (vertical): no se descarga
  //    ningún video aunque el escritorio use uno.
  if (isMobile) {
    const src =
      mobileBackground ||
      (backgroundType === "video" ? "/background.webp" : background);
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={src}
        src={src}
        alt=""
        decoding="async"
        fetchPriority="high"
        className="fixed inset-0 w-full max-w-screen h-full object-cover -z-10 select-none pointer-events-none"
      />
    );
  }
  if (backgroundType === "image") {
    return (
      <picture className="fixed inset-0 -z-10 pointer-events-none select-none">
        <source media="(max-width: 767px)" srcSet={mobileBackground} />
        <source media="(min-width: 768px)" srcSet={background} />
        <img
          src={background}
          alt=""
          decoding="async"
          className="fixed inset-0 w-full max-w-screen h-full object-cover -z-10 select-none pointer-events-none"
          fetchPriority="high"
        />
      </picture>
    );
  }

  return null;
}
