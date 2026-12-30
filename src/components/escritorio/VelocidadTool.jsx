"use client";
import Velocidad from "./Velocidad";
import { Marco } from "./ui";

export default function VelocidadTool(props) {
  return (
    <Marco {...props} titulo="Velocidad">
      {Velocidad}
    </Marco>
  );
}
