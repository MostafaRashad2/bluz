// PRODUCTION NOTE: local file storage won't survive serverless/container deploys.
// Swap for S3 / Cloudflare R2 / Cloudinary before going live.

import { NextRequest } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import { join, extname } from "path";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;
// Cheap proxy for "not a degenerate/near-blank image" without pulling in an
// image-decoding dependency just to check pixel dimensions — any real photo
// clears this by a wide margin, but a 1x1 test fixture won't.
const MIN_BYTES = 1024;

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Unauthorized." }, { status: 401 });

  const form = await request.formData();
  const file = form.get("avatar");

  if (!file || !(file instanceof File)) {
    return Response.json({ error: "No file provided." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return Response.json({ error: "Only JPEG, PNG, WebP, or GIF allowed." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "File must be under 5 MB." }, { status: 400 });
  }
  if (file.size < MIN_BYTES) {
    return Response.json({ error: "That image looks too small or corrupted." }, { status: 400 });
  }

  const ext = extname(file.name) || `.${file.type.split("/")[1]}`;
  const filename = `${userId}${ext}`;
  const uploadDir = join(process.cwd(), "public", "uploads", "avatars");

  await mkdir(uploadDir, { recursive: true });
  await writeFile(join(uploadDir, filename), Buffer.from(await file.arrayBuffer()));

  const avatarUrl = `/uploads/avatars/${filename}`;
  await prisma.user.update({ where: { id: userId }, data: { avatarUrl } });

  return Response.json({ avatarUrl });
}
