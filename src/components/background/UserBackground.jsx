"use client";

import { useFireStore } from "@/store/fireStore";
import { useShallow } from "zustand/react/shallow";
import { useState, useEffect, useMemo, useRef } from "react";
import { useIsMobile } from "@/hooks/useIsMobile";

// Optimiza URLs de Cloudinary (los videos de R2 se sirven tal cual)
function getOptimizedVideoUrl(url, isMobile) {
  if (!url || !url.includes("cloudinary.com")) return url;
  const transformations = isMobile
    ? "q_auto:low,w_800,c_scale,f_auto"
    : "q_auto:eco,w_1920,c_scale,f_auto";
  return url.replace("/upload/", `/upload/${transformations}/`);
}

function BackgroundVideo({ src }) {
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
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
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
        }}
      />
    </div>
  );
}

// Índice del fondo que toca según la hora (mismo en todos los dispositivos).
// Solo re-renderiza este componente pequeño al cambiar de turno.
function useRotationSlot(minutes, count) {
  const period = Math.max(1, Number(minutes) || 30) * 60 * 1000;
  const [slot, setSlot] = useState(() => Math.floor(Date.now() / period));
  useEffect(() => {
    if (count < 2) return;
    let timer;
    const arm = () => {
      const wait = period - (Date.now() % period) + 50;
      timer = setTimeout(() => {
        setSlot(Math.floor(Date.now() / period));
        arm();
      }, wait);
    };
    setSlot(Math.floor(Date.now() / period));
    arm();
    return () => clearTimeout(timer);
  }, [period, count]);
  return count ? slot % count : 0;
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

  // Rotación: en móvil solo imágenes
  const items = useMemo(() => {
    if (!rotation?.enabled) return [];
    const list = Array.isArray(rotation.items) ? rotation.items : [];
    return isMobile ? list.filter((i) => i.type === "image") : list;
  }, [rotation, isMobile]);
  const index = useRotationSlot(rotation?.minutes, items.length);
  const rotated = items.length >= 2 ? items[index] : null;

  if (rotated) {
    if (rotated.type === "video") {
      return <BackgroundVideo src={getOptimizedVideoUrl(rotated.url, false)} />;
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={rotated.url}
        src={rotated.url}
        alt=""
        decoding="async"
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
