import { NextResponse } from "next/server";
import { getProviderStatuses } from "@/lib/ai-client";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json(getProviderStatuses(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to inspect providers.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
