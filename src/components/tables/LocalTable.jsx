"use client";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import ThemeVars from "@/components/ThemeVars";
import { useAdaptiveTheme } from "@/hooks/useAdaptiveTheme";
import ToolErrorBoundary from "@/components/ToolErrorBoundary";
import { TOOL_NAMES } from "@/lib/tools";
import { toolAnchorId } from "@/components/toolbars/MobileShell";
import { EXPANDABLE, useExpandedTools, useFillHeight } from "@/hooks/useExpandedTools";

import { usePageStore } from "@/store/PageStore";
import { useEffect, useState } from "react";
import WelcomePanel from "@/components/onboarding/WelcomePanel";
function ComponentSkeleton({ height }) {
  return (
    <div
      style={{ height }}
      className="rounded-[4px] overflow-hidden bg-gray-900/20 animate-pulse"
    />
  );
}
const componentMap = {
  notes: dynamic(() => import("@/components/block/notes"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  calculator: dynamic(() => import("@/components/calculator/calculator"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  videoTrimmer: dynamic(() => import("@/components/videoTrimmer/videoTrimmer"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  colorpicker: dynamic(() => import("@/components/colorPicker/colorPicker"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  conversor: dynamic(() => import("@/components/conversor/Conversor"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  links: dynamic(() => import("@/components/links/links"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  colors: dynamic(() => import("@/components/colors/colors"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  editor: dynamic(() => import("@/components/imageCropper/ImageCropper"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  qr: dynamic(() => import("@/components/qrgenerator/QRGenerator"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  apiTester: dynamic(() => import("@/components/testApi/testApi"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="500px" />,
  }),
  jwt: dynamic(() => import("@/components/hasher/hasher"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="500px" />,
  }),
  webanalyzer: dynamic(() => import("@/components/webanalyzer/webanalyzer"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  bgremove: dynamic(() => import("@/components/bgremove/BackgroundRemover"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  gradients: dynamic(() => import("@/components/gradients/GradientMaker"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  currency: dynamic(() => import("@/components/currency/CurrencyConverter"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  datos: dynamic(() => import("@/components/escritorio/DatosTool"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  contacts: dynamic(() => import("@/components/escritorio/ContactosTool"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  timer: dynamic(() => import("@/components/escritorio/TemporizadorTool"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  speed: dynamic(() => import("@/components/escritorio/VelocidadTool"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  voice: dynamic(() => import("@/components/voice/VoiceTool"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
  studio: dynamic(() => import("@/components/studio/CameraStudio"), {
    ssr: false,
    loading: () => <ComponentSkeleton height="350px" />,
  }),
};
export default function LocalTable() {
  const {
    colors,
    links,
    api,
    toolbarArea,
    setApi,
    socketApi,
    setSocketApi,
    setColors,
    setLinks,
    notes,
    setNotes,
    theme,
    setTheme,
    setTextTheme,
    textTheme,
    accent2Theme,
    inkTheme,
    adaptiveTheme,
    applyLiveTheme,
    displayColors,
    setDisplayColors,
    displayLinks,
    setDisplayLinks,
    onboarded,
    setOnboarded,
    setAuthenticate,
    moveColor,
    moveLink,
    moveNotes,
    noteFolders,
    setNoteFolders,
    favoriteFolders,
    setFavoriteFolders,
    gradients,
    setGradients,
    apiCollections,
    setApiCollections,
    apiEnv,
    setApiEnv,
  } = usePageStore();
  // Tema adaptativo al fondo (si está activado)
  useAdaptiveTheme(adaptiveTheme, applyLiveTheme);
  // La bienvenida depende de localStorage: se muestra solo tras montar
  // para no causar diferencias entre el HTML del servidor y el cliente.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Modo foco: solo si la herramienta ampliada está activa (al cerrarla se olvida)
  const [focus, toggleExpanded] = useExpandedTools(toolbarArea);
  // Al mostrar u ocultar el header cambia el espacio libre: volver a medir
  const headerOpen = usePageStore((s) => !!s.tabs?.header);
  const focusHeight = useFillHeight(focus ? toolAnchorId(focus) : null, headerOpen);
  const componentsArray = toolbarArea.map((item) => ({
    id: item.id,
    label: item.label,
    Component: componentMap[item.label],
  }));
  return (
    <motion.div
      layout
      className={`${focus ? "" : "2xl:w-9/12"} w-full overflow-hidden grid grid-cols-1 md:grid-cols-2 items-start justify-center gap-y-4 md:gap-5 p-3 md:p-4 max-md:pb-28`}
    >
      <ThemeVars theme={theme} textTheme={textTheme} accent2Theme={accent2Theme} inkTheme={inkTheme} />
      <AnimatePresence mode="popLayout">
        {mounted && !onboarded && (
          <WelcomePanel
            key="welcome"
            onDismiss={setOnboarded}
            onSignIn={() => setAuthenticate(true)}
          />
        )}
        {componentsArray.map((component, i) => (
          <motion.div
            key={component.label}
            id={toolAnchorId(component.label)}
            layout
            style={{
              color: textTheme,
              ...(component.label === focus && focusHeight ? { height: focusHeight } : {}),
            }}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{
              layout: { type: "spring", stiffness: 300, damping: 25 },
              duration: 0.35,
              ease: [0.2, 0.8, 0.2, 1],
              delay: Math.min(i * 0.04, 0.3),
            }}
            className={`ft-card ft-card-size w-full overflow-hidden scroll-mt-28 ${
              focus ? (component.label === focus ? "md:col-span-2" : "md:hidden") : ""
            } ${
              component.label === "colorpicker"
                ? "hidden md:block"
                : ""
            }`}
          >
            <span aria-hidden className="ft-card-sheen" />
            <ToolErrorBoundary name={TOOL_NAMES[component.label] ?? component.label}>
            <component.Component
              expanded={component.label === focus}
              onToggleExpand={
                EXPANDABLE.has(component.label) ? () => toggleExpanded(component.label) : undefined
              }
              theme={theme}
              setTheme={setTheme}
              textTheme={textTheme}
              setTextTheme={setTextTheme}
              notes={notes}
              setNotes={setNotes}
              colors={colors}
              setColors={setColors}
              links={links}
              setLinks={setLinks}
              api={api}
              setApi={setApi}
              socketApi={socketApi}
              setSocketApi={setSocketApi}
              moveColor={moveColor}
              moveLink={moveLink}
              moveNotes={moveNotes}
              displayColors={displayColors}
              setDisplayColors={setDisplayColors}
              displayLinks={displayLinks}
              setDisplayLinks={setDisplayLinks}
              noteFolders={noteFolders}
              setNoteFolders={setNoteFolders}
              favoriteFolders={favoriteFolders}
              setFavoriteFolders={setFavoriteFolders}
              gradients={gradients}
              setGradients={setGradients}
              apiCollections={apiCollections}
              setApiCollections={setApiCollections}
              apiEnv={apiEnv}
              setApiEnv={setApiEnv}
            />
            </ToolErrorBoundary>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}
