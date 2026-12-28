"use client";
import { motion } from "framer-motion";
import {
  IconArrowBigUpLines,
  IconCloud,
  IconHandFinger,
  IconX,
} from "@tabler/icons-react";

const FEATURES = [
  "12 herramientas",
  "Todo a un clic",
  "Sincronización en la nube",
  "Fondos de imagen y video",
  "Temas personalizados",
];

const STEPS = [
  {
    icon: IconArrowBigUpLines,
    text: "Haz clic en una herramienta del encabezado para agregarla; arrastra las activas para reordenarlas",
    mobile: "Toca «Herramientas» abajo y elige las que quieras; mantén pulsada una activa para reordenar",
  },
  { icon: IconHandFinger, text: "Úsala: tus datos se quedan en este navegador" },
  { icon: IconCloud, text: "Inicia sesión para sincronizarlos en todos tus dispositivos" },
];

// Presentación para la primera visita. Se oculta al cerrarla o al
// activar la primera herramienta.
export default function WelcomePanel({ onDismiss, onSignIn }) {
  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12, transition: { duration: 0.2 } }}
      transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
      className="ft-panel ft-welcome md:col-span-2 relative p-6 md:p-8"
      aria-labelledby="welcome-title"
    >
      <button
        onClick={onDismiss}
        aria-label="Cerrar bienvenida"
        className="absolute right-3 top-3 p-2 opacity-60 hover:opacity-100 transition-opacity"
      >
        <IconX size={20} />
      </button>

      <p className="font-mono text-xs tracking-widest uppercase text-ft-ink/50">
        Kit para desarrolladores
      </p>
      <h1
        id="welcome-title"
        className="mt-2 text-3xl md:text-4xl font-extrabold tracking-tight text-ft-ink"
      >
        Tus herramientas de desarrollo, <span className="text-[color:var(--ft-text)]">a un clic.</span>
      </h1>
      <p className="mt-3 max-w-2xl text-sm md:text-base text-ft-ink/70 leading-relaxed">
        Códigos QR, JWT, peticiones a APIs, selector de color, conversión de imágenes y más,
        en un espacio personalizable pensado para desarrolladores y diseñadores.
      </p>

      <ul className="mt-4 flex flex-wrap gap-2">
        {FEATURES.map((f) => (
          <li key={f} className="ft-chip">
            {f}
          </li>
        ))}
      </ul>

      <ol className="mt-6 grid gap-3 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, text, mobile }, i) => (
          <li key={text} className="flex items-start gap-3">
            <span className="ft-tool shrink-0 h-9 w-9 flex items-center justify-center font-mono text-sm">
              {i + 1}
            </span>
            <span className="flex items-center gap-2 text-sm text-ft-ink/80 pt-1.5">
              <Icon size={18} className="shrink-0 text-[color:var(--ft-text)]" />
              {mobile ? (
                <>
                  <span className="hidden md:inline">{text}</span>
                  <span className="md:hidden">{mobile}</span>
                </>
              ) : (
                text
              )}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          onClick={onDismiss}
          className="ft-tool px-5 py-2 font-semibold uppercase tracking-wider text-sm"
          style={{ backgroundColor: "var(--ft-text)", color: "var(--ft-theme)" }}
        >
          Empezar
        </button>
        <button
          onClick={onSignIn}
          className="ft-tool px-5 py-2 font-semibold uppercase tracking-wider text-sm flex items-center gap-2"
        >
          <IconCloud size={18} /> Inicia sesión para sincronizar
        </button>
      </div>
    </motion.section>
  );
}
