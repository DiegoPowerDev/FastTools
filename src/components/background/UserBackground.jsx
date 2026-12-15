"use client";

import { useFireStore } from "@/store/fireStore";
import { useShallow } from "zustand/react/shallow";
import { useState, useEffect, useRef } from "react";

// Detecta móvil con matchMedia: solo notifica al cruzar el umbral,
// no en cada píxel de redimensionado como hacía el listener de "resize".
function useIsMobile(query = "(max-width: 768px)") {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return isMobile;
}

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

export default function UserBackgroundImage() {
  const { background, mobileBackground, backgroundType } = useFireStore(
    useShallow((s) => ({
      background: s.background,
      mobileBackground: s.mobileBackground,
      backgroundType: s.backgroundType,
    }))
  );
  const isMobile = useIsMobile();

  // 1. Video de fondo (solo escritorio; en móvil se usa la imagen)
  if (backgroundType === "video" && background && !isMobile) {
    return <BackgroundVideo src={getOptimizedVideoUrl(background, false)} />;
  }

  // 2. Imagen de fondo
  if (backgroundType === "image" || isMobile) {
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
