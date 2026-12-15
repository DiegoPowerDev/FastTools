"use client";
import { motion } from "framer-motion";
import {
  IconArrowBigUpLines,
  IconCloud,
  IconHandFinger,
  IconX,
} from "@tabler/icons-react";

const FEATURES = [
  "12 tools",
  "Drag & drop workspace",
  "Cloud sync",
  "Image & video wallpapers",
  "Custom themes",
];

const STEPS = [
  { icon: IconArrowBigUpLines, text: "Drag a tool from the header onto the toolbar" },
  { icon: IconHandFinger, text: "Use it — your data stays in this browser" },
  { icon: IconCloud, text: "Sign in to sync it across all your devices" },
];

// Presentación para la primera visita. Se oculta al cerrarla o al
// arrastrar la primera herramienta.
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
        aria-label="Dismiss welcome"
        className="absolute right-3 top-3 p-2 opacity-60 hover:opacity-100 transition-opacity"
      >
        <IconX size={20} />
      </button>

      <p className="font-mono text-xs tracking-widest uppercase text-white/50">
        {"> developer toolkit"}
      </p>
      <h1
        id="welcome-title"
        className="mt-2 text-3xl md:text-4xl font-extrabold tracking-tight text-white"
      >
        Your dev tools, <span className="text-[color:var(--ft-text)]">one drag away.</span>
      </h1>
      <p className="mt-3 max-w-2xl text-sm md:text-base text-white/70 leading-relaxed">
        QR codes, JWTs, API requests, color picking, image conversion and more —
        in one customizable workspace built for developers and designers.
      </p>

      <ul className="mt-4 flex flex-wrap gap-2">
        {FEATURES.map((f) => (
          <li key={f} className="ft-chip">
            {f}
          </li>
        ))}
      </ul>

      <ol className="mt-6 grid gap-3 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, text }, i) => (
          <li key={text} className="flex items-start gap-3">
            <span className="ft-tool shrink-0 h-9 w-9 flex items-center justify-center font-mono text-sm">
              {i + 1}
            </span>
            <span className="flex items-center gap-2 text-sm text-white/80 pt-1.5">
              <Icon size={18} className="shrink-0 text-[color:var(--ft-text)]" />
              {text}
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
          Start building
        </button>
        <button
          onClick={onSignIn}
          className="ft-tool px-5 py-2 font-semibold uppercase tracking-wider text-sm flex items-center gap-2"
        >
          <IconCloud size={18} /> Sign in to sync
        </button>
      </div>
    </motion.section>
  );
}
