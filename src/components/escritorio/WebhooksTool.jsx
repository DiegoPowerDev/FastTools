"use client";
import Webhooks from "./Webhooks";
import { Marco } from "./ui";

export default function WebhooksTool(props) {
  return (
    <Marco {...props} titulo="Webhooks">
      {Webhooks}
    </Marco>
  );
}
