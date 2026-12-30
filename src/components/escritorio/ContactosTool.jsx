"use client";
import Contactos from "./Contactos";
import { Marco } from "./ui";

export default function ContactosTool(props) {
  return (
    <Marco {...props} titulo="Contactos">
      {Contactos}
    </Marco>
  );
}
