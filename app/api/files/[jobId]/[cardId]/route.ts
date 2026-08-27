import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import { cardFilePath } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string; cardId: string }> }
) {
  const { jobId, cardId } = await params;
  const filePath = cardFilePath(jobId, cardId);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Not found or already expired" }, { status: 404 });
  }
  const buf = fs.readFileSync(filePath);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
