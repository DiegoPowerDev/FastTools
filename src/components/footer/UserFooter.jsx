"use client";
import { useFireStore } from "@/store/fireStore";
import { useShallow } from "zustand/react/shallow";
import { motion } from "framer-motion";

export default function UserFooter() {
  const { tabs, textTheme } = useFireStore(
    useShallow((s) => ({ tabs: s.tabs, textTheme: s.textTheme }))
  );

  if (!tabs.header) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      style={{ color: textTheme, background: "black" }}
      className="hidden md:flex font-bold justify-between items-center pr-20"
    >
      <div className="h-full w-full items-center flex justify-end">
        <a href="https://diegotorres-portfoliodev.vercel.app">
          Diseñado y desarrollado por Diego Torres
        </a>
      </div>
    </motion.div>
  );
}
