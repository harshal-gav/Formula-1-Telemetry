import { NextResponse } from "next/server";
import { getSeasonRacesEnriched, getRoundLiveDetails } from "@/lib/api/f1-live-server";
import { getSignalRWeekendSummary } from "@/lib/api/f1-signalr-live";
import { SEASON_YEAR } from "@/lib/season";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const slim = url.searchParams.get("slim") === "1";
    const roundParam = url.searchParams.get("round");
    const requestedRound = roundParam ? Number(roundParam) : undefined;

    const { races, liveGP, latestCompletedGP, nextUpcomingGP, scheduleRaces, sessionsByGP } =
      await getSeasonRacesEnriched(new Date(), { fresh: true });

    const requestedGP =
      requestedRound && Number.isFinite(requestedRound)
        ? races.find((r) => r.round === requestedRound) || null
        : null;

    const focusGP = requestedGP || liveGP || nextUpcomingGP || latestCompletedGP;
    const isFocusLive = focusGP?.status === "live";

    const [focusDetails, liveRaceSummary] = await Promise.all([
      !slim && focusGP
        ? getRoundLiveDetails(focusGP, new Date(), {
            fresh: true,
            preloadedScheduleRaces: scheduleRaces,
            preloadedSessionsByGP: sessionsByGP,
          })
        : Promise.resolve(null),
      (isFocusLive ? focusGP : liveGP)
        ? getSignalRWeekendSummary((isFocusLive ? focusGP : liveGP)!).catch(() => null)
        : Promise.resolve(null),
    ]);

    return NextResponse.json(
      {
        season: SEASON_YEAR,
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
          "Cache-Control":
            liveRaceSummary?.isLive || liveGP
              ? "public, s-maxage=15, stale-while-revalidate=45"
              : "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to resolve weekend status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
