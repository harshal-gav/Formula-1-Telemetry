import { NextResponse } from "next/server";
import { getSeasonRacesEnriched, getRoundLiveDetails } from "@/lib/api/f1-live-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { races, liveGP, latestCompletedGP, nextUpcomingGP } =
      await getSeasonRacesEnriched(new Date());

    const focusGP = liveGP || nextUpcomingGP || latestCompletedGP;
    const focusDetails = focusGP ? await getRoundLiveDetails(focusGP, new Date()) : null;

    return NextResponse.json(
      {
        timestamp: new Date().toISOString(),
        liveGP,
        nextUpcomingGP,
        latestCompletedGP,
        focusDetails,
        races,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to resolve weekend status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
