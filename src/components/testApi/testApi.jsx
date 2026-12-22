"use client";
import { useState } from "react";
import Rest from "./rest";
import Websocket from "./websocket";
import { IconArrowsMaximize, IconArrowsMinimize, IconBrandSocketIo } from "@tabler/icons-react";
import { useIsMobile } from "@/hooks/useIsMobile";
export default function ApiTester({
  theme,
  textTheme,
  api,
  setApi,
  socketApi,
  setSocketApi,
  apiCollections,
  setApiCollections,
  apiEnv,
  setApiEnv,
  expanded: expandedProp = false,
  onToggleExpand,
}) {
  const [modo, setModo] = useState("rest");
  // La vista ampliada es solo de escritorio
  const isMobile = useIsMobile();
  const expanded = expandedProp && !isMobile;
  return (
    <div
      style={{
        border: `2px solid ${theme}`,
        color: textTheme,
      }}
      className=" h-full overflow-hidden flex flex-col items-center justify-start w-full rounded-xl shadow-xl"
    >
      <div
        style={{
          backgroundColor: theme,
        }}
        className={`relative min-h-14 items-center justify-center md:grid grid-cols-6 md:grid-rows-1 flex w-full`}
      >
        <div className="ft-title md:col-start-1 md:col-end-4 text-base md:text-xl w-full font-bold uppercase flex justify-center items-center text-center whitespace-nowrap">
          PROBADOR DE API
        </div>
        <div className="md:col-start-4 md:col-end-7 flex shrink-0 justify-center items-center gap-2 md:gap-4 pr-2 md:pr-0">
          <button
            style={{
              color: textTheme,
              outline:
                modo === "rest"
                  ? `2px solid ${textTheme}`
                  : `1px solid ${textTheme}40`,
            }}
            className={`flex px-2 py-1 md:p-2 text-xs md:text-base rounded font-bold items-center justify-center gap-2 hover:opacity-70`}
            onClick={() => setModo("rest")}
          >
            <div>HTTP</div>
          </button>
          <button
            style={{
              color: textTheme,
              outline:
                modo != "rest"
                  ? `2px solid ${textTheme}`
                  : `1px solid ${textTheme}40`,
            }}
            className={`flex px-2 py-1 md:p-2 text-xs md:text-base rounded font-bold items-center justify-center gap-1 md:gap-2 hover:opacity-70`}
            onClick={() => setModo("websocket")}
          >
            <div>WEBSOCKET </div>
            <IconBrandSocketIo className="h-4 w-4 md:h-6 md:w-6" />
          </button>
        </div>
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? "Reducir a una columna" : "Ampliar a dos columnas"}
            title={expanded ? "Reducir" : "Ampliar: colecciones, petición y respuesta a la vez"}
            className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded p-2 hover:opacity-80 active:scale-110 md:block"
          >
            {expanded ? <IconArrowsMinimize size={22} /> : <IconArrowsMaximize size={22} />}
          </button>
        )}
      </div>
      {modo === "rest" ? (
        <Rest
          theme={theme}
          textTheme={textTheme}
          api={api}
          setApi={setApi}
          apiCollections={apiCollections}
          setApiCollections={setApiCollections}
          apiEnv={apiEnv}
          setApiEnv={setApiEnv}
          expanded={expanded}
        />
      ) : (
        <Websocket
          theme={theme}
          textTheme={textTheme}
          socketApi={socketApi}
          setsocketApi={setSocketApi}
        />
      )}
    </div>
  );
}
