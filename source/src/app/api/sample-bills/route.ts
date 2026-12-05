import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { detectMimeType } from "@/lib/pipeline/extractBill";

export const runtime = "nodejs";

const REMOTE_TRAINING_BILLS = [
  "IESCO_0004.jpg",
  "KESC_0004.png",
  "KESC_0008.png",
  "LESCO_0005.png",
  "LESCO_0006.png",
];

const GITHUB_RAW_TRAIN_BASE =
  "https://raw.githubusercontent.com/AwaisAhmedShahid/challenge-001-interactive-bill-decoder/main/data/train/bills";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file");
  const repoRoot = path.resolve(process.cwd(), "..");
  const trainDir = path.join(/*turbopackIgnore: true*/ repoRoot, "data", "train", "bills");
  const testDir = path.join(/*turbopackIgnore: true*/ repoRoot, "data", "test", "bills");
  const bundledDir = path.join(process.cwd(), "public", "sample-bills");

  if (file) {
    const safeName = path.basename(file);
    for (const dir of [trainDir, testDir, bundledDir]) {
      const fullPath = path.join(/*turbopackIgnore: true*/ dir, safeName);
      try {
        const buf = await fs.readFile(/*turbopackIgnore: true*/ fullPath);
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

    if (REMOTE_TRAINING_BILLS.includes(safeName)) {
      try {
        const res = await fetch(`${GITHUB_RAW_TRAIN_BASE}/${safeName}`);
        if (res.ok) {
          const arr = await res.arrayBuffer();
          return new NextResponse(arr, {
            headers: {
              "Content-Type": detectMimeType(safeName),
              "Cache-Control": "public, max-age=3600",
            },
          });
        }
      } catch {
        // fall through to 404
      }
    }

    return NextResponse.json({ error: "Sample bill not found" }, { status: 404 });
  }

  const listDir = async (dir: string, split: "train" | "test") => {
    try {
      const files = await fs.readdir(/*turbopackIgnore: true*/ dir);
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

  if (train.length === 0 && test.length === 0) {
    const bundled = await listDir(bundledDir, "train");
    if (bundled.length > 0) {
      return NextResponse.json({ samples: bundled });
    }
    return NextResponse.json({
      samples: REMOTE_TRAINING_BILLS.map((name) => ({ name, split: "train" })),
    });
  }

  return NextResponse.json({ samples: [...train, ...test] });
}
