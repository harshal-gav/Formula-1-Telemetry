import { NextResponse } from "next/server";
import { getSeasonRacesEnriched, getRoundLiveDetails } from "@/lib/api/f1-live-server";
import { getSignalRWeekendSummary } from "@/lib/api/f1-signalr-live";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { races, liveGP, latestCompletedGP, nextUpcomingGP } =
      await getSeasonRacesEnriched(new Date());

    const focusGP = liveGP || nextUpcomingGP || latestCompletedGP;
    const [focusDetails, liveRaceSummary] = await Promise.all([
      focusGP ? getRoundLiveDetails(focusGP, new Date()) : Promise.resolve(null),
      liveGP ? getSignalRWeekendSummary(liveGP).catch(() => null) : Promise.resolve(null),
    ]);

    return NextResponse.json(
      {
        timestamp: new Date().toISOString(),
        liveGP,
        nextUpcomingGP,
        latestCompletedGP,
        focusDetails,
        liveRaceSummary,
        races,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": liveRaceSummary?.isLive
            ? "no-store, no-cache, must-revalidate"
            : "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to resolve weekend status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
