import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: Request) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return jsonError("Image file is required", 400);
    }
    if (!file.type.startsWith("image/")) {
      return jsonError("Only image files are allowed", 400);
    }
    if (file.size > MAX_BYTES) {
      return jsonError("Image must be 2 MB or smaller", 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "novel-assets";

    if (supabaseUrl && serviceKey) {
      const ext = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "png";
      const objectPath = `${userOrRes.userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const uploadRes = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${bucket}/${objectPath}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": file.type,
            "x-upsert": "true",
          },
          body: buffer,
        }
      );

      if (uploadRes.ok) {
        const publicUrl = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${objectPath}`;
        return jsonOk({ url: publicUrl, storage: "supabase" });
      }
    }

    // Fallback: inline base64 data URL so uploads work immediately without extra bucket config
    const base64 = buffer.toString("base64");
    return jsonOk({
      url: `data:${file.type};base64,${base64}`,
      storage: "inline",
    });
  } catch (err) {
    console.error("Upload error:", err);
    return jsonError("Failed to process image upload", 500);
  }
}
