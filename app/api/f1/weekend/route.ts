import { NextResponse } from "next/server";
import { getSeasonRacesEnriched, getRoundLiveDetails } from "@/lib/api/f1-live-server";
import { getSignalRWeekendSummary } from "@/lib/api/f1-signalr-live";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const slim = new URL(req.url).searchParams.get("slim") === "1";
    const { races, liveGP, latestCompletedGP, nextUpcomingGP } =
      await getSeasonRacesEnriched(new Date(), { fresh: true });

    const focusGP = liveGP || nextUpcomingGP || latestCompletedGP;
    const [focusDetails, liveRaceSummary] = await Promise.all([
      !slim && focusGP
        ? getRoundLiveDetails(focusGP, new Date(), { fresh: true })
        : Promise.resolve(null),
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
        races: slim ? [] : races,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": liveRaceSummary?.isLive
            ? "public, s-maxage=20, stale-while-revalidate=60"
            : "public, s-maxage=300, stale-while-revalidate=1800",
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to resolve weekend status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
