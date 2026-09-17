import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { STORAGE_DIR } from "@/lib/store";

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string; filename: string }> }
) {
  const { jobId, filename } = await params;
  const ext = path.extname(filename).slice(1).toLowerCase();
  const contentType = CONTENT_TYPE_BY_EXT[ext];
  // filename is server-generated (nanoid + known ext), but never trust a
  // path segment blindly — reject anything that isn't a bare filename.
  if (!contentType || filename.includes("/") || filename.includes("..")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const filePath = path.join(/* turbopackIgnore: true */ STORAGE_DIR, jobId, "uploads", filename);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Not found or already expired" }, { status: 404 });
  }

  const buf = fs.readFileSync(filePath);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    },
  });
}
