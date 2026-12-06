import { NextRequest, NextResponse } from "next/server";
import { getProLiveTimingData } from "@/lib/api/openf1-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const gpId = searchParams.get("gpId") || "losail";
    const sessionType = searchParams.get("sessionType") || "auto";
    const roundStr = searchParams.get("round");
    const round = roundStr ? Number(roundStr) : undefined;

    const payload = await getProLiveTimingData(gpId, sessionType, round);

    const cacheHeader = payload.session?.isLive
      ? "public, s-maxage=15, stale-while-revalidate=30"
      : "public, s-maxage=1800, stale-while-revalidate=86400";

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": cacheHeader,
      },
    });
  } catch (err: any) {
    console.error("[API /telemetry/live] Error:", err);
    return NextResponse.json(
      { error: "Failed to load live timing data", details: err?.message },
      { status: 500 }
    );
  }
}
