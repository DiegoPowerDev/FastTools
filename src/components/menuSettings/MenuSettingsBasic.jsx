import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { IconColorSwatch } from "@tabler/icons-react";
import { Input } from "../ui/input";
import ThemePresets from "./ThemePresets";
import ThemeEditor from "./ThemeEditor";
import DataBackup from "./DataBackup";
import { pageStore, usePageStore } from "@/store/PageStore";
import { RestModeSetting } from "../RestMode";

export default function MenuSettingsBasic({
  colors,
  theme,
  setTheme,
  textTheme,
  setTextTheme,
  setBackground,
  background,
  mobileBackground,
  setMobileBackground,
}) {
  const [newBackground, setNewBackground] = useState("/background.webp");
  const [newMobileBackground, setNewMobileBackground] =
    useState("/background.webp");
  const accent2Theme = usePageStore((s) => s.accent2Theme);
  const inkTheme = usePageStore((s) => s.inkTheme);
  const setAccent2Theme = usePageStore((s) => s.setAccent2Theme);
  const setInkTheme = usePageStore((s) => s.setInkTheme);
  const setPalette = usePageStore((s) => s.setPalette);
  const adaptiveTheme = usePageStore((s) => s.adaptiveTheme);
  const setAdaptiveTheme = usePageStore((s) => s.setAdaptiveTheme);
  const restMinutes = usePageStore((s) => s.restMinutes);
  const setRestMinutes = usePageStore((s) => s.setRestMinutes);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    setNewBackground(background);
  }, []);

  return (
    <div className="flex flex-col w-full h-full items-center justify-center">
      <div className="w-full flex flex-col gap-8 items-center justify-center">
        <div className="w-full h-full flex flex-col items-center justify-center gap-4">
          <ThemePresets
            theme={theme}
            textTheme={textTheme}
            accent2Theme={accent2Theme}
            inkTheme={inkTheme}
            setPalette={setPalette}
            adaptiveTheme={adaptiveTheme}
            setAdaptiveTheme={setAdaptiveTheme}
          />
          <ThemeEditor
            colors={colors}
            theme={theme}
            textTheme={textTheme}
            accent2Theme={accent2Theme}
            inkTheme={inkTheme}
            setTheme={setTheme}
            setTextTheme={setTextTheme}
            setAccent2Theme={setAccent2Theme}
            setInkTheme={setInkTheme}
            isDesktop={isDesktop}
          />
        </div>
        {isDesktop ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2">
            <img
              src={background}
              alt={"Nuevo fondo"}
              className="max-h-40 max-w-64 rounded "
              fetchPriority="high"
            />

            <div className="w-5/6">
              <Input
                value={newBackground}
                onChange={(e) => setNewBackground(e.target.value)}
              />
              <Button
                style={{ backgroundColor: theme, color: textTheme }}
                className="text-ft-ink w-full bg-black border-2 border-white flex  items-center justify-center gap-2"
                onClick={() => {
                  if (newBackground === "") {
                    setBackground("/icono.png");
                  } else {
                    setBackground(newBackground);
                  }
                }}
              >
                <IconColorSwatch />
                USAR DE FONDO
              </Button>
            </div>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2">
            {mobileBackground && (
              <img
                src={mobileBackground}
                alt={"Nuevo fondo"}
                className="max-h-40 max-w-64 rounded "
                fetchPriority="high"
              />
            )}

            <div className="w-5/6">
              <Input
                aria-label="URL del fondo del móvil"
                placeholder="URL de una imagen vertical"
                value={newMobileBackground}
                onChange={(e) => setNewMobileBackground(e.target.value)}
              />
              <Button
                style={{ backgroundColor: theme, color: textTheme }}
                className="text-ft-ink w-full bg-black border-2 border-white flex  items-center justify-center gap-2"
                onClick={() => {
                  if (newMobileBackground === "") {
                    setMobileBackground("/icono.png");
                  } else {
                    setMobileBackground(newMobileBackground);
                  }
                }}
              >
                <IconColorSwatch />
                USAR DE FONDO
              </Button>
            </div>
          </div>
        )}
        <RestModeSetting value={restMinutes} onChange={setRestMinutes} theme={theme} textTheme={textTheme} />
        <DataBackup store={pageStore} mode="guest" />
      </div>
    </div>
  );
}
