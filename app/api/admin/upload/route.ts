import { NextResponse } from "next/server";
import { apiError, HttpError, requireAdminProfile } from "@/lib/auth/guard";
import { isR2Configured, r2PublicUrl, UPLOAD_LIMITS, uploadToR2 } from "@/lib/storage";
import { newId } from "@/lib/crypto";

export const runtime = "nodejs";

/** Upload an image (cover/avatar) or product file to Cloudflare R2. */
export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    if (!isR2Configured()) {
      throw new HttpError(503, "Cloudflare R2 is not configured. Set R2_* environment variables first, or paste an external URL.");
    }
    const form = await request.formData();
    const file = form.get("file");
    const kindRaw = String(form.get("kind") ?? "image");
    const kind = kindRaw === "file" ? "file" : "image";
    if (!(file instanceof File)) throw new HttpError(400, "Choose a file to upload.");
    if (file.size <= 0) throw new HttpError(400, "The file is empty.");
    if (file.size > UPLOAD_LIMITS.maxBytes) {
      throw new HttpError(413, `File is too large. Max ${Math.round(UPLOAD_LIMITS.maxBytes / (1024 * 1024))} MB.`);
    }
    if (!UPLOAD_LIMITS.allowedMime.includes(file.type || "application/octet-stream")) {
      throw new HttpError(415, `Unsupported file type: ${file.type || "unknown"}.`);
    }
    if (kind === "image" && !file.type.startsWith("image/")) {
      throw new HttpError(415, "Choose an image file for cover/avatar uploads.");
    }
    const extMatch = file.name.toLowerCase().match(/\.([a-z0-9]{1,8})$/);
    const ext = extMatch ? extMatch[1] : kind === "image" ? "png" : "bin";
    const key = `${kind === "image" ? "images" : "products"}/${profile.id}/${newId(kind === "image" ? "img" : "file")}.${ext}`;
    const body = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadToR2({ key, body, contentType: file.type || "application/octet-stream" });
    return NextResponse.json({
      ok: true,
      key: uploaded.key,
      size: uploaded.size,
      url: r2PublicUrl(uploaded.key),
    });
  } catch (error) {
    return apiError(error);
  }
}
