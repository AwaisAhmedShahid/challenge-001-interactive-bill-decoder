import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { detectMimeType } from "@/lib/pipeline/extractBill";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file");
  const repoRoot = path.resolve(process.cwd(), "..");
  const trainDir = path.join(repoRoot, "data", "train", "bills");
  const testDir = path.join(repoRoot, "data", "test", "bills");

  if (file) {
    const safeName = path.basename(file);
    for (const dir of [trainDir, testDir]) {
      const fullPath = path.join(dir, safeName);
      try {
        const buf = await fs.readFile(fullPath);
        return new NextResponse(new Uint8Array(buf), {
          headers: {
            "Content-Type": detectMimeType(fullPath),
            "Cache-Control": "no-store",
          },
        });
      } catch {
        // check next dir
      }
    }
    return NextResponse.json({ error: "Sample bill not found" }, { status: 404 });
  }

  const listDir = async (dir: string, split: "train" | "test") => {
    try {
      const files = await fs.readdir(dir);
      return files
        .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
        .sort()
        .map((name) => ({ name, split }));
    } catch {
      return [];
    }
  };

  const [train, test] = await Promise.all([
    listDir(trainDir, "train"),
    listDir(testDir, "test"),
  ]);

  return NextResponse.json({ samples: [...train, ...test] });
}
