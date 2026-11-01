import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import fs from "node:fs";
import path from "node:path";
import { getJob, updateJob, uploadFilePath } from "@/lib/store";
import { ALLOWED_MEDIA_TYPES, getImageMeta, toRenderSize } from "@/lib/images";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

const EXT_BY_MEDIA_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
};

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file" }, { status: 400 });
  }
  if (!ALLOWED_MEDIA_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Unsupported format — use JPEG, PNG, WebP, or GIF" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "File too large — max 10MB" }, { status: 400 });
  }

  const data = Buffer.from(await file.arrayBuffer());
  const meta = await getImageMeta(data);
  if (!meta) {
    return NextResponse.json({ error: "Could not read this image" }, { status: 400 });
  }

  // Phone photos routinely land at several MB — nothing downstream needs
  // that: the final render caps sources at RENDER_MAX_WIDTH anyway (see
  // lib/render.tsx), so storing (and re-serving, to the review screen's
  // thumbnails) the untouched original is pure waste. Shrink once here,
  // right at upload, instead of every later read paying for it.
  const resized = await toRenderSize(data);

  const ext = EXT_BY_MEDIA_TYPE[file.type];
  const fileId = nanoid(10);
  const filePath = uploadFilePath(id, fileId, ext);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, resized);

  const url = `/api/uploads/${id}/${fileId}.${ext}`;
  updateJob(id, { availableImages: [...job.availableImages, url] });

  return NextResponse.json({ url });
}
