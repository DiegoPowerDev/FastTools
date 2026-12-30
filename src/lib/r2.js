// Cliente de Cloudflare R2 (API compatible con S3) para las rutas del servidor.
// Las credenciales salen de .env.local / variables del hosting.
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const Bucket = () => process.env.R2_BUCKET_NAME;

// URL firmada para que el navegador suba un archivo directamente (PUT)
export const presignPut = (Key, ContentType, expiresIn = 600) =>
  getSignedUrl(r2, new PutObjectCommand({ Bucket: Bucket(), Key, ContentType }), { expiresIn });

// URL firmada de descarga; con fileName fuerza "Guardar como" con ese nombre
export const presignGet = (Key, fileName, expiresIn = 3600) =>
  getSignedUrl(
    r2,
    new GetObjectCommand({
      Bucket: Bucket(),
      Key,
      ...(fileName && {
        ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      }),
    }),
    { expiresIn }
  );

export async function getBuffer(Key) {
  const res = await r2.send(new GetObjectCommand({ Bucket: Bucket(), Key }));
  return Buffer.from(await res.Body.transformToByteArray());
}

export const putBuffer = (Key, Body, ContentType) =>
  r2.send(new PutObjectCommand({ Bucket: Bucket(), Key, Body, ContentType }));

export const deleteKey = (Key) => r2.send(new DeleteObjectCommand({ Bucket: Bucket(), Key }));

// Borra todo lo que empiece por el prefijo (en lotes de hasta 1000)
export async function deletePrefix(Prefix) {
  let ContinuationToken;
  do {
    const list = await r2.send(new ListObjectsV2Command({ Bucket: Bucket(), Prefix, ContinuationToken }));
    const keys = (list.Contents || []).map((o) => ({ Key: o.Key }));
    if (keys.length) {
      await r2.send(new DeleteObjectsCommand({ Bucket: Bucket(), Delete: { Objects: keys, Quiet: true } }));
    }
    ContinuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (ContinuationToken);
}

// Archivos de un prefijo en orden alfabético (hasta 1000): [{ key, size }]
export async function listKeys(Prefix) {
  const list = await r2.send(new ListObjectsV2Command({ Bucket: Bucket(), Prefix }));
  return (list.Contents || []).map((o) => ({ key: o.Key, size: o.Size || 0 }));
}

// Contenido de un archivo o null si no existe
export async function getOrNull(Key) {
  try {
    return await getBuffer(Key);
  } catch (e) {
    if (e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}
