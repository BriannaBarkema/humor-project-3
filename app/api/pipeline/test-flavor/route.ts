import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const supabase = await createClient();

  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  const humorFlavorIdRaw = String(form.get("humorFlavorId") ?? "").trim();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }
  if (!humorFlavorIdRaw) {
    return NextResponse.json({ error: "Missing humorFlavorId" }, { status: 400 });
  }

  const contentType = file.type || "image/jpeg";

  // Step 1: presign
  const presignRes = await fetch("https://api.almostcrackd.ai/pipeline/generate-presigned-url", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ contentType }),
  });
  if (!presignRes.ok) {
    const txt = await presignRes.text();
    return NextResponse.json({ error: "presign_failed", details: txt }, { status: 502 });
  }
  const { presignedUrl, cdnUrl } = await presignRes.json();

  // Step 2: upload bytes to presignedUrl
  const putRes = await fetch(presignedUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!putRes.ok) {
    const txt = await putRes.text();
    return NextResponse.json({ error: "upload_failed", details: txt }, { status: 502 });
  }

  // Step 3: register uploaded image url
  const regRes = await fetch("https://api.almostcrackd.ai/pipeline/upload-image-from-url", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ imageUrl: cdnUrl, isCommonUse: false }),
  });
  if (!regRes.ok) {
    const txt = await regRes.text();
    return NextResponse.json({ error: "register_failed", details: txt }, { status: 502 });
  }
  const { imageId } = await regRes.json();

  // Step 4: generate captions for specific humor flavor
  const genRes = await fetch("https://api.almostcrackd.ai/pipeline/generate-captions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ imageId, humorFlavorId: Number(humorFlavorIdRaw) }),
  });
  if (!genRes.ok) {
    const txt = await genRes.text();
    return NextResponse.json({ error: "generate_failed", details: txt }, { status: 502 });
  }

  const captions = await genRes.json();
  return NextResponse.json({ imageId, cdnUrl, captions });
}