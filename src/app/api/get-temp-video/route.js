import { requireUser } from "@/lib/serverAuth";
import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function POST(req) {
  try {
    const { uid } = await req.json();

    if (!uid) {
      return NextResponse.json({ error: "Falta el uid" }, { status: 400 });
    }
    const { error: authError } = await requireUser(req, uid);
    if (authError) return authError;

    const list = await cloudinary.search
      .expression(`folder:fasttools/${uid}/temp AND resource_type:video`)
      .sort_by("created_at", "desc")
      .max_results(1)
      .execute();

    if (list.resources.length === 0) {
      return NextResponse.json({ exists: false });
    }


    return NextResponse.json({
      exists: true,
      publicId: list.resources[0].public_id,
      url: list.resources[0].secure_url,
    });
  } catch (error) {
    console.error("Error fetching temp video:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
