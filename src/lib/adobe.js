// Ayudantes de servidor para Adobe PDF Services (solo se usan en src/app/api/pdf).
// Las credenciales vienen de ADOBE_CLIENT_ID / ADOBE_CLIENT_SECRET (.env.local).
import {
  ServicePrincipalCredentials,
  PDFServices,
} from "@adobe/pdfservices-node-sdk";
import { Readable } from "stream";

let cached = null;

export function createPDFServices() {
  if (!process.env.ADOBE_CLIENT_ID || !process.env.ADOBE_CLIENT_SECRET) {
    throw new Error("Faltan las credenciales de Adobe en el servidor");
  }
  if (!cached) {
    const credentials = new ServicePrincipalCredentials({
      clientId: process.env.ADOBE_CLIENT_ID,
      clientSecret: process.env.ADOBE_CLIENT_SECRET,
    });
    cached = new PDFServices({ credentials });
  }
  return cached;
}

export const bufferToStream = (buffer) => Readable.from(buffer);

export async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}
