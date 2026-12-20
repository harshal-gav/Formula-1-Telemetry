import { NextRequest, NextResponse } from "next/server";
import { getProLiveTimingData } from "@/lib/api/openf1-server";
import { findFocusGrandPrix, GRAND_PRIX_LIST } from "@/lib/grand-prix";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const defaultGp = findFocusGrandPrix();
    const gpId = searchParams.get("gpId") || defaultGp.id;
    const sessionType = searchParams.get("sessionType") || "auto";
    const roundStr = searchParams.get("round");
    const round = roundStr ? Number(roundStr) : undefined;
    const isSlim = searchParams.get("slim") === "1";

    const payload = await getProLiveTimingData(gpId, sessionType, round);

    const matchedGp = GRAND_PRIX_LIST.find(
      (g) => g.id.toLowerCase() === gpId.toLowerCase() || (round !== undefined && g.round === round)
    );
    const isCompletedArchive = matchedGp?.status === "completed" && payload.mode === "openf1";

    const cacheHeader = payload.session?.isLive
      ? "public, s-maxage=3, stale-while-revalidate=6"
      : isCompletedArchive
      ? "public, s-maxage=3600, stale-while-revalidate=86400"
      : "public, s-maxage=30, stale-while-revalidate=60";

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
