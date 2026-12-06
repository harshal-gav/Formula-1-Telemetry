import { NextRequest, NextResponse } from "next/server";
import { getProSessionData } from "@/lib/api/openf1-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const gpId = searchParams.get("gpId") || "losail";
    const sessionType = searchParams.get("sessionType") || "auto";
    const roundStr = searchParams.get("round");
    const round = roundStr ? Number(roundStr) : undefined;
    const includeJolpica = searchParams.get("includeJolpica") === "1";

    const payload = await getProSessionData(gpId, sessionType, round, includeJolpica);

    const cacheHeader = payload.session?.isLive
      ? "public, s-maxage=12, stale-while-revalidate=30"
      : "public, s-maxage=3600, stale-while-revalidate=86400";

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": cacheHeader,
      },
    });
  } catch (err: any) {
    console.error("[API /telemetry/session] Error:", err);
    return NextResponse.json(
      { error: "Failed to load session telemetry", details: err?.message },
      { status: 500 }
    );
  }
}
