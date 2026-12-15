import { requireUser } from "@/lib/serverAuth";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Firma una subida directa a Cloudinary para PDF grandes (Vercel no acepta
// cuerpos de más de ~4,5 MB). El servidor de /api/pdf la descarga y la borra.
export async function POST(req) {
  try {
    const { uid } = await req.json();
    if (!uid) return Response.json({ error: "Falta el uid" }, { status: 400 });
    const { error: authError } = await requireUser(req, uid);
    if (authError) return authError;

    const timestamp = Math.round(Date.now() / 1000);
    const folder = `fasttools/${uid}/pdf`;
    const publicId = `in-${crypto.randomUUID()}`;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder, public_id: publicId },
      process.env.CLOUDINARY_API_SECRET
    );
    return Response.json({
      signature,
      timestamp,
      folder,
      publicId,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
    });
  } catch (error) {
    console.error("Firma PDF:", error);
    return Response.json({ error: "No se pudo preparar la subida" }, { status: 500 });
  }
}
