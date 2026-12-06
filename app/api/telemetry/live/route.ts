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
    const isSlim = searchParams.get("slim") === "1";

    const payload = await getProLiveTimingData(gpId, sessionType, round);

    const cacheHeader = payload.session?.isLive
      ? "public, s-maxage=3, stale-while-revalidate=6"
      : "public, s-maxage=3600, stale-while-revalidate=86400";

    const body = isSlim
      ? {
          gpId: payload.gpId,
          round: payload.round,
          mode: payload.mode,
          session: payload.session,
          totalLaps: payload.totalLaps,
          weather: payload.weather,
          latestFrame: payload.frames[payload.frames.length - 1] || null,
          raceControl: payload.raceControl,
          teamRadio: payload.teamRadio,
          pitStops: payload.pitStops,
          overallBest: payload.overallBest,
        }
      : payload;

    return NextResponse.json(body, {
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
