import { NextRequest, NextResponse } from "next/server";
import { getProTelemetryTrace } from "@/lib/api/openf1-server";
import { findFocusGrandPrix, GRAND_PRIX_LIST, getGrandPrixWeekendInfo } from "@/lib/grand-prix";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const defaultGp = findFocusGrandPrix();
    const gpId = searchParams.get("gpId") || defaultGp.id;
    const sessionType = searchParams.get("sessionType") || "auto";
    const sessionKey = searchParams.get("sessionKey") ? Number(searchParams.get("sessionKey")) : undefined;
    const driver1Number = searchParams.get("driver1") ? Number(searchParams.get("driver1")) : undefined;
    const driver2Number = searchParams.get("driver2") ? Number(searchParams.get("driver2")) : undefined;
    const lap1 = searchParams.get("lap1") ? Number(searchParams.get("lap1")) : undefined;
    const lap2 = searchParams.get("lap2") ? Number(searchParams.get("lap2")) : undefined;

    const payload = await getProTelemetryTrace({
      gpId,
      sessionKey,
      driver1Number,
      driver2Number,
      lap1,
      lap2,
      sessionType,
    });

    const matchedGp = GRAND_PRIX_LIST.find(
      (g) => g.id.toLowerCase() === gpId.toLowerCase() || g.round.toString() === gpId
    );
    const isGpLive = matchedGp ? getGrandPrixWeekendInfo(matchedGp).status === "live" : false;
    const isCompletedArchive = matchedGp?.status === "completed" && payload.mode === "openf1";

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control":
          isGpLive && payload.sessionKey
            ? "public, s-maxage=12, stale-while-revalidate=30"
            : isCompletedArchive
            ? "public, s-maxage=3600, stale-while-revalidate=86400"
            : "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (err: any) {
    console.error("[API /telemetry/trace] Error:", err);
    return NextResponse.json(
      { error: "Failed to load car telemetry trace", details: err?.message },
      { status: 500 }
    );
  }
}
