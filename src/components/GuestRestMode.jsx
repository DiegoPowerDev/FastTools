"use client";
import { usePageStore } from "@/store/PageStore";
import RestMode from "./RestMode";

export default function GuestRestMode() {
  const minutes = usePageStore((s) => s.restMinutes);
  return <RestMode minutes={minutes} />;
}
