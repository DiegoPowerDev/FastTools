import React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import toast from "react-hot-toast";

export default function ColorGrillMobile({ colors, theme, setTheme, mode, label }) {
  return (
    // Solo los colores guardados, en filas que se ajustan al ancho del modal
    // (las casillas vacías no se muestran: antes ensanchaban el modal)
    <div className="flex w-full flex-wrap content-start gap-1">
      {colors.filter((e) => e?.color).map((e, i) => (
        <TooltipProvider key={i} delayDuration={1}>
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                onClick={() => {
                  if (e.color) {
                    setTheme(`${e.color}`);
                    toast(() => (
                      <span className="flex items-center justify-center gap-4">
                        Color de {label || (mode === "Theme" ? "tema" : "texto")} actualizado
                        <div
                          className="h-4 w-4"
                          style={{ backgroundColor: `#${e.color}` }}
                        ></div>
                      </span>
                    ));
                  }
                }}
                style={{
                  backgroundColor: `#${e.color}`,
                  outline: theme?.toLowerCase() === `#${e.color}`.toLowerCase() ? `2px solid white` : "",
                  borderRadius: "5px",
                }}
                className="w-4 h-4"
              ></div>
            </TooltipTrigger>
            {e.nombre && (
              <TooltipContent>
                <p className="select-none">{e.nombre}</p>
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
      ))}
    </div>
  );
}
