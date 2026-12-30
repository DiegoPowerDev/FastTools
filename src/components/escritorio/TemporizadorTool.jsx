"use client";
import Temporizador from "./Temporizador";
import { Marco } from "./ui";

export default function TemporizadorTool(props) {
  return (
    <Marco {...props} titulo="Temporizador">
      {Temporizador}
    </Marco>
  );
}
