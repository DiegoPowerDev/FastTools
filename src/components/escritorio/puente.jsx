"use client";
// Lo que en la app de escritorio hace el sistema (guardar, confirmar, avisar), hecho en el navegador.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import hotToast from "react-hot-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const toast = (mensaje, tono) => (tono === "danger" ? hotToast.error(mensaje) : tono === "warn" ? hotToast(mensaje) : hotToast.success(mensaje));

const TIPOS = { csv: "text/csv;charset=utf-8", json: "application/json" };
export async function saveFile(nombre, datos, ext) {
  const url = URL.createObjectURL(new Blob([datos], { type: TIPOS[ext] || "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

// Pregunta con el diálogo de la web; se resuelve con sí o no
export const confirmar = (texto) =>
  new Promise((responder) => {
    const caja = document.body.appendChild(document.createElement("div"));
    const raiz = createRoot(caja);
    const cerrar = (si) => {
      responder(si);
      setTimeout(() => {
        raiz.unmount();
        caja.remove();
      });
    };
    raiz.render(
      <AlertDialog open onOpenChange={(v) => !v && cerrar(false)}>
        <AlertDialogContent style={{ backgroundColor: "var(--ft-theme)", borderColor: "var(--ft-text)" }} className="text-ft-ink">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar</AlertDialogTitle>
            <AlertDialogDescription className="text-ft-muted">{texto}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-ft-accent/50 bg-transparent text-ft-ink hover:bg-ft-accent/10 hover:text-ft-ink">Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-ft-danger text-white hover:bg-ft-danger/80" onClick={() => cerrar(true)}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  });

// Preferencia guardada en este navegador
export function useLocal(clave, inicial) {
  const [v, setV] = useState(() => {
    try {
      const s = localStorage.getItem(clave);
      return s == null ? inicial : JSON.parse(s);
    } catch {
      return inicial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(clave, JSON.stringify(v));
    } catch {}
  }, [clave, v]);
  return [v, setV];
}

// Repite fn cada ms; se pausa con la pestaña oculta
export function useInterval(fn, ms) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (ms == null) return;
    const id = setInterval(() => !document.hidden && ref.current(), ms);
    const alVer = () => !document.hidden && ref.current();
    document.addEventListener("visibilitychange", alVer);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVer);
    };
  }, [ms]);
}

// Avisos del sistema: el permiso se pide al poner en marcha el temporizador
export const prepararAvisos = () => {
  if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission()?.catch?.(() => {});
};
export function avisar(titulo, body) {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(titulo, { body, icon: "/icono.png" });
  } catch {
    // Chrome en Android no admite este tipo de aviso: quedan el sonido y el mensaje
  }
}
