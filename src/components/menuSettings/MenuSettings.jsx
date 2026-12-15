import { authFetch } from "@/lib/authFetch";
import React, { useEffect, useRef, useState } from "react";
import styles from "../style.module.css";
import { Button } from "../ui/button";
import {
  IconImageInPicture,
  IconPencil,
  IconPlus,
  IconVideoOff,
} from "@tabler/icons-react";
import { getAuth } from "firebase/auth";
import { useFireStore } from "@/store/fireStore";
import toast from "react-hot-toast";
import ColorGrill from "./colorGrill";
import { cn } from "@/lib/utils";
import ColorGrillMobile from "./colorGrillMobile";
import ThemePresets from "./ThemePresets";
import DataBackup from "./DataBackup";
import { fireStore } from "@/store/fireStore";
import { RestModeSetting } from "../RestMode";
import VideoOptimizer from "../background/VideoOptimizer";
import WallpaperRotation from "../background/WallpaperRotation";

export default function MenuSettings() {
  const {
    theme,
    setTheme,
    textTheme,
    setTextTheme,
    setBackground,
    setMobileBackground,
    mobileBackground,
    colors,
    setBackgroundType,
    restMinutes,
    setRestMinutes,
  } = useFireStore();
  const [video, setVideo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editable, setEditable] = useState(false);
  const [mode, setMode] = useState("Text");
  const [images, setImages] = useState([]);
  const [isDesktop, setIsDesktop] = useState(false);
  const auth = getAuth();
  const uid = auth.currentUser?.uid;
  async function loadImages() {
    try {
      const res = await authFetch(`/api/upload/${uid}`);
      if (!res.ok) {
        throw new Error(`Error fetching images: ${res.status}`);
      }
      const data = await res.json();
      const list = Array(12).fill("");
      data.forEach((e) => {
        // extraer número de video desde la URL
        const match = e.secure_url.match(/image(\d+)/);
        if (!match) return;

        const index = Number(match[1]) - 1;

        if (index >= 0 && index < 12) {
          list[index] = e.secure_url;
        }
      });
      setImages(list);
    } catch (error) {
      console.error("Error loading images", error);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    setLoading(true);
    loadImages();
  }, []);

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return (
    <div className="flex flex-col w-full h-full items-center justify-center md:pb-8">
      <div className="w-full flex flex-col gap-2 md:gap-4 items-center justify-center">
        <div className="w-full h-full flex flex-col items-center justify-center gap-4">
          <ThemePresets
            theme={theme}
            textTheme={textTheme}
            setTheme={setTheme}
            setTextTheme={setTextTheme}
          />
          <div className="ft-section-label w-full !mb-0">Personalizado</div>
          <div className="flex w-full h-full gap-2 items-center">
            <Button
              style={{
                backgroundColor: theme,
                color: textTheme,
                outline:
                  mode != "Theme"
                    ? `2px solid ${textTheme}`
                    : `1px solid ${textTheme}40`,
              }}
              className={cn(mode === "Theme" && "opacity-50", "font-bold")}
              onClick={() => {
                setMode("Text");
              }}
            >
              TEXTO
            </Button>
            <Button
              style={{
                backgroundColor: theme,
                color: textTheme,
                outline:
                  mode === "Theme"
                    ? `2px solid ${textTheme}`
                    : `1px solid ${textTheme}40`,
              }}
              className={cn(
                mode != "Theme" && "opacity-50",
                "hover:animate-in font-bold "
              )}
              onClick={() => {
                setMode("Theme");
              }}
            >
              TEMA
            </Button>
          </div>
          {mode === "Theme" && (
            <>
              {isDesktop ? (
                <div
                  style={{ border: `1px solid ${textTheme}` }}
                  className=" w-full h-full items-center justify-center  rounded p-2 flex"
                >
                  <ColorGrill
                    colors={colors}
                    theme={theme}
                    setTheme={setTheme}
                    mode={mode}
                  />
                </div>
              ) : (
                <div
                  style={{ border: `1px solid ${textTheme}` }}
                  className="flex w-full h-full items-center justify-center  rounded p-2 "
                >
                  <ColorGrillMobile
                    colors={colors}
                    theme={theme}
                    setTheme={setTheme}
                    mode={mode}
                  />
                </div>
              )}
            </>
          )}
          {mode === "Text" && (
            <>
              {isDesktop ? (
                <div
                  style={{ border: `1px solid ${textTheme}` }}
                  className=" w-full h-full items-center justify-center rounded p-2 flex "
                >
                  <ColorGrill
                    mode={mode}
                    colors={colors}
                    theme={textTheme}
                    setTheme={setTextTheme}
                  />
                </div>
              ) : (
                <div
                  style={{ border: `1px solid ${textTheme}` }}
                  className="flex w-full h-full items-center justify-center rounded p-2 "
                >
                  <ColorGrillMobile
                    mode={mode}
                    colors={colors}
                    theme={textTheme}
                    setTheme={setTextTheme}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <div className="w-full h-full flex flex-col items-center justify-center gap-2">
          <div
            className=" w-full h-8 flex justify-between items-center gap-4"
            style={{ backgroundColor: theme, color: textTheme }}
          >
            <div></div>
            <div className="font-bold">
              <span className="hidden md:inline">FONDO DE PANTALLA</span>
              <span className="md:hidden">FONDO DEL MÓVIL</span>
            </div>
            <button className="bg-white text-black rounded h-10 w-10 items-center justify-center flex">
              <IconPencil
                onClick={() => setEditable(!editable)}
                className={editable && styles.pulse}
                size={40}
              />
            </button>
          </div>
          <div className="hidden md:flex w-full h-8 gap-2 items-center">
            <Button
              style={{
                backgroundColor: theme,
                color: textTheme,
                outline: !video
                  ? `2px solid ${textTheme}`
                  : `1px solid ${textTheme}40`,
              }}
              className={cn(
                video && "opacity-50",
                "hover:animate-in font-bold "
              )}
              onClick={() => {
                setVideo(false);
              }}
            >
              IMAGEN
            </Button>
            <Button
              style={{
                backgroundColor: theme,
                color: textTheme,
                outline: video
                  ? `2px solid ${textTheme}`
                  : `1px solid ${textTheme}40`,
              }}
              className={cn(!video && "opacity-50", "font-bold")}
              onClick={() => {
                setVideo(true);
              }}
            >
              VIDEO
            </Button>
          </div>

          <p className="md:hidden w-full font-mono text-[11px] text-white/60">
            En el móvil el fondo es una imagen: elige una vertical. No cambia el
            fondo del escritorio.
          </p>
          {video ? (
            <BackgroundVideo
              uid={uid}
              setBackgroundType={setBackgroundType}
              theme={theme}
              editable={editable}
              setBackground={setBackground}
              textTheme={textTheme}
            />
          ) : (
            <div
              style={{
                backgroundColor: theme,
                color: textTheme,
              }}
              className="w-full md:h-40 min-h-40 flex  overflow-hidden items-center justify-center"
            >
              {loading ? (
                <div
                  style={{ border: `2px solid ${textTheme}` }}
                  className="animate-spin rounded-full h-6 w-6"
                ></div>
              ) : (
                <div className="w-full h-full grid md:grid-cols-4 md:grid-rows-3 grid-cols-4 gap-1.5 p-1.5 md:p-0 place-content-center md:gap-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((e, i) => (
                    <div
                      key={i}
                      className="w-full h-full flex items-center justify-center cursor-pointer"
                    >
                      <div className="w-full h-full flex items-center justify-center">
                        <BackgroundImage
                          uid={uid}
                          textTheme={textTheme}
                          image={images}
                          theme={theme}
                          setImages={setImages}
                          modo={editable}
                          setBackgroundType={setBackgroundType}
                          slot={e}
                          setBackground={setBackground}
                          setMobileBackground={setMobileBackground}
                          mobileBackground={mobileBackground}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <WallpaperRotation uid={uid} images={images} theme={theme} textTheme={textTheme} />
        <RestModeSetting
          value={restMinutes}
          onChange={setRestMinutes}
          theme={theme}
          textTheme={textTheme}
        />
        <DataBackup store={fireStore} mode="user" />
      </div>
    </div>
  );
}
function BackgroundVideo({
  theme,
  uid,
  textTheme,
  setBackgroundType,
  setBackground,
  editable,
}) {
  const [videoUrl, setVideoUrl] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  async function load() {
    if (!uid) {
      setIsLoading(false);
      return;
    }

    try {
      const res = await authFetch(`/api/get-background-video/${uid}`);

      const data = await res.json();

      const list = Array(6).fill("");
      data.forEach((e) => {
        // extraer número de video desde la URL
        const match = e.secure_url.match(/video(\d)/);
        if (!match) return;

        const index = Number(match[1]) - 1;

        if (index >= 0 && index < 6) {
          list[index] = e.secure_url;
        }
      });
      setVideoUrl(list);
    } catch (error) {
      console.error("Error loading video:", error);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [uid]);

  if (isLoading) {
    return (
      <div
        style={{ backgroundColor: theme, color: textTheme }}
        className="w-full h-40 flex rounded-xl items-center justify-center"
      >
        <div
          style={{ border: `2px solid ${textTheme}` }}
          className="animate-spin rounded-full h-6 w-6 border-t-transparent"
        ></div>
      </div>
    );
  }
  return (
    <div className="h-40 w-full bg-black overflow-hidden shadow-2xl flex items-center justify-center">
      <div className="w-full h-full grid grid-cols-3 grid-rows-2 gap-1">
        {[1, 2, 3, 4, 5, 6].map((e) => (
          <SimpleVideo
            uid={uid}
            theme={theme}
            videoUrl={videoUrl}
            isLoading={isLoading}
            textTheme={textTheme}
            setBackgroundType={setBackgroundType}
            setBackground={setBackground}
            editable={editable}
            key={e}
            id={e}
            setVideoUrl={setVideoUrl}
          />
        ))}
      </div>
    </div>
  );
}

function SimpleVideo({
  id,
  uid,
  theme,
  textTheme,
  setBackgroundType,
  setBackground,
  editable,
  videoUrl,
  setVideoUrl,
}) {
  const videoRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(null); // video a optimizar antes de subir
  const fileInputRef = useRef(null);

  const uploadTemp = async (file) => {
    setLoading(true);
    try {
      // 1. Obtener la URL de subida firmada desde nuestro servidor
      const sigResponse = await authFetch("/api/get-background-signature", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, id, contentType: file.type }),
      });

      if (!sigResponse.ok) throw new Error("No se pudo obtener la URL de subida");
      const { uploadUrl, publicUrl } = await sigResponse.json();

      // 2. Subir directamente a Cloudflare R2
      // IMPORTANTE: Usamos PUT y el cuerpo es directamente el archivo 'file'
      const uploadResponse = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
        headers: {
          "Content-Type": file.type,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error("Falló la subida a R2");
      }

      // 3. Actualizar el estado con la URL pública + cache busting
      const finalUrl = `${publicUrl}?t=${Date.now()}`;

      setVideoUrl((prev) => {
        const next = [...prev];
        next[id - 1] = finalUrl;
        return next;
      });

      toast.success("¡Video subido correctamente!");
    } catch (error) {
      console.error("Error uploading video:", error);
      toast.error(error.message || "Error al subir el video.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 🔥 Validar tipo de archivo
    if (!file.type.startsWith("video/")) {
      toast.error("Selecciona un archivo de video válido.");
      e.target.value = null;
      return;
    }

    // Antes de subir se ofrece optimizarlo (recortar, bajar resolución,
    // quitar audio). Así también caben gameplays de más de 50 MB.
    setPending(file);
    e.target.value = null; // Limpiar input
  };

  if (loading) {
    return (
      <div
        style={{
          backgroundColor: theme,
          color: textTheme,
          border: `1px solid ${textTheme}`,
        }}
        className="w-full h-20 flex rounded-xl items-center justify-center"
      >
        <div
          style={{ border: `2px solid ${textTheme}` }}
          className="animate-spin rounded-full h-6 w-6 border-t-transparent"
        ></div>
      </div>
    );
  }

  return (
    <>
      <div
        style={{ border: `1px solid ${textTheme}` }}
        onClick={() => {
          if (!editable && videoUrl[id - 1]) {
            setBackgroundType("video");
            setBackground(videoUrl[id - 1]);
            toast.success("¡Video de fondo aplicado!");
          }
        }}
        className={` w-full h-full flex items-center justify-center ${
          !editable ? "cursor-pointer hover:opacity-80 transition-opacity" : ""
        }`}
      >
        <label
          htmlFor={editable ? `video-upload-${id}` : undefined}
          className="w-full h-full flex items-center justify-center"
        >
          {videoUrl[id - 1] ? (
            // Vista previa ligera: solo descarga los metadatos y muestra un
            // fotograma (#t=1). Se reproduce únicamente al pasar el mouse,
            // en lugar de tener todos los gameplays sonando a la vez.
            <video
              ref={videoRef}
              src={`${videoUrl[id - 1]}#t=1`}
              preload="metadata"
              loop
              muted
              playsInline
              disablePictureInPicture
              crossOrigin="anonymous"
              onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
              onMouseLeave={(e) => e.currentTarget.pause()}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-xs opacity-50 select-none">
              {editable ? <IconPlus /> : <IconVideoOff />}
            </div>
          )}
        </label>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileSelect}
        className="hidden"
        id={`video-upload-${id}`}
      />
      <VideoOptimizer
        file={pending}
        theme={theme}
        textTheme={textTheme}
        onCancel={() => setPending(null)}
        onDone={(f) => {
          setPending(null);
          uploadTemp(f);
        }}
      />
    </>
  );
}

function BackgroundImage({
  image,
  modo,
  theme,
  textTheme,
  setBackground,
  setBackgroundType,
  setMobileBackground,
  mobileBackground,
  setImages,
  slot,
  uid,
}) {
  const url = image[slot - 1];
  const base = (u) => (u || "").split("?")[0];
  const isMobileCurrent = !!url && base(url) === base(mobileBackground);
  const [uploading, setUploading] = useState(false);

  async function replaceImage(file) {
    try {
      setUploading(true);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("slot", slot);

      const res = await authFetch(`/api/upload/${uid}`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error(`Error: ${res.status}`);

      const data = await res.json();

      if (data.secure_url) {
        const url = data.secure_url;

        // ✅ Actualizar correctamente el array de imágenes
        setImages((prev) => {
          const next = [...prev];
          next[slot - 1] = url + `?t=${Date.now()}`; // cache-busting
          return next;
        });
      }

      toast.success("¡Imagen subida correctamente!");
      return data;
    } catch (error) {
      console.error("❌ Error replacing image:", error);
      toast.error("No se pudo subir la imagen");
      throw error;
    } finally {
      setUploading(false);
    }
  }

  const handleImage = async (e) => {
    e.preventDefault();
    const file = e.target.files[0];
    if (!file) return;

    // Validar tipo de archivo
    if (!file.type.startsWith("image/")) {
      toast.error("Selecciona un archivo de imagen válido");
      return;
    }

    // Validar tamaño (opcional, ej: máximo 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error("La imagen debe pesar menos de 10 MB");
      return;
    }

    try {
      await replaceImage(file);
    } catch (error) {
      console.error("Error al subir imagen:", error);
    }
  };

  return (
    <>
      {/* Desktop */}
      <div
        onClick={
          !modo && image[slot - 1]
            ? () => {
                setBackgroundType("image");
                setBackground(image[slot - 1]);
                toast((t) => (
                  <span className="flex items-center justify-center gap-4">
                    Fondo actualizado
                    <img
                      className="h-8"
                      src={image[slot - 1]}
                      alt="background"
                    />
                  </span>
                ));
              }
            : undefined
        }
        className="w-full h-full items-center justify-center relative hidden md:flex"
      >
        {modo && (
          <input
            type="file"
            id={`image${slot}`}
            className="hidden"
            onChange={handleImage}
            accept="image/png, image/jpeg, image/jpg, image/webp"
            disabled={uploading}
          />
        )}

        <label
          htmlFor={modo ? `image${slot}` : undefined}
          className={`w-full h-12 flex items-center justify-center ${
            modo ? "cursor-pointer" : ""
          }`}
        >
          {image[slot - 1] ? (
            <img
              style={{
                border: modo && `1px solid ${textTheme}`,
                boxShadow: `0px 0px 1px ${textTheme}`,
                opacity: uploading ? 0.5 : 1,
              }}
              src={image[slot - 1]}
              alt={`Imagen ${slot}`}
              className="object-contain h-full w-full cursor-pointer"
            />
          ) : (
            <div
              style={{ backgroundColor: textTheme, color: theme }}
              className="w-full h-full flex items-center justify-center"
            >
              <IconImageInPicture />
            </div>
          )}

          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <div
                style={{ borderColor: textTheme }}
                className="animate-spin rounded-full h-6 w-6 border-2 border-t-transparent"
              ></div>
            </div>
          )}
        </label>
      </div>

      {/* Mobile */}
      <div
        onClick={
          !modo && image[slot - 1]
            ? () => {
                // Solo el fondo del móvil: el tipo (imagen/video) es del escritorio
                setMobileBackground(image[slot - 1]);
                toast((t) => (
                  <span className="flex items-center justify-center gap-4">
                    Fondo actualizado
                    <img
                      className="h-8"
                      src={image[slot - 1]}
                      alt="background"
                    />
                  </span>
                ));
              }
            : undefined
        }
        className="w-full h-full items-center justify-center relative flex md:hidden"
      >
        {modo && (
          <input
            type="file"
            id={`image-mobile-${slot}`}
            className="hidden"
            onChange={handleImage}
            accept="image/png, image/jpeg, image/jpg, image/webp"
            disabled={uploading}
          />
        )}

        <label
          htmlFor={modo ? `image-mobile-${slot}` : undefined}
          aria-label={
            modo ? `Subir imagen ${slot}` : `Usar imagen ${slot} de fondo en el móvil`
          }
          className={`relative w-full aspect-[9/16] flex items-center justify-center overflow-hidden rounded-[3px] ${
            modo ? "cursor-pointer" : ""
          }`}
          style={{
            outline: isMobileCurrent
              ? `2px solid ${textTheme}`
              : `1px solid ${textTheme}${modo ? "" : "55"}`,
            boxShadow: isMobileCurrent ? `0 0 14px -2px ${textTheme}` : undefined,
          }}
        >
          {image[slot - 1] ? (
            <img
              style={{ opacity: uploading ? 0.5 : 1 }}
              src={image[slot - 1]}
              alt={`Imagen ${slot}`}
              className="object-cover h-full w-full"
            />
          ) : (
            <div
              style={{ backgroundColor: textTheme, color: theme }}
              className="w-full h-full flex items-center justify-center"
            >
              <IconImageInPicture />
            </div>
          )}

          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <div
                style={{ borderColor: textTheme }}
                className="animate-spin rounded-full h-6 w-6 border-2 border-t-transparent"
              ></div>
            </div>
          )}
        </label>
      </div>
    </>
  );
}
