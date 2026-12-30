"use client";
import Datos from "./Datos";
import { Marco } from "./ui";

export default function DatosTool(props) {
  return (
    <Marco {...props} titulo="Datos y JSON">
      {Datos}
    </Marco>
  );
}
