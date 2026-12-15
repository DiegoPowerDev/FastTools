"use client";
import { motion } from "framer-motion";
import { IconArrowBigUpLines } from "@tabler/icons-react";

// Se muestra cuando no hay herramientas activas en la barra.
export default function EmptyBoard() {
  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="md:col-span-2 h-[220px] ft-empty !bg-black/80"
    >
      <IconArrowBigUpLines size={40} stroke={1.5} className="animate-bounce" />
      <div className="ft-empty-title">Your board is empty</div>
      <div className="ft-empty-hint">
        Drag a tool from the header and drop it on the toolbar above
      </div>
    </motion.div>
  );
}
