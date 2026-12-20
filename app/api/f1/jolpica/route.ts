import { NextRequest, NextResponse } from "next/server";
import { fetchJolpicaLive } from "@/lib/api/f1-live-server";
import { SEASON_YEAR } from "@/lib/season";

export const dynamic = "force-dynamic";

const ALLOWED_ENDPOINT_PATTERN =
  /^\/(current|\d{4})(\/(\d+|last))?\/?(results|qualifying|driverStandings|constructorStandings|pitstops|laps(\/\d+)?|drivers)?\.json(\?(limit=\d+|offset=\d+)(&(limit=\d+|offset=\d+))*)?$/;

export async function GET(req: NextRequest) {
  const endpoint = req.nextUrl.searchParams.get("endpoint") || `/${SEASON_YEAR}.json`;
  const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

  if (!ALLOWED_ENDPOINT_PATTERN.test(normalized)) {
    return NextResponse.json({ error: "Unsupported Jolpica endpoint" }, { status: 400 });
  }

  const ttl =
    normalized.includes("driverStandings") ||
    normalized.includes("constructorStandings") ||
    normalized.includes("results") ||
    normalized.includes("qualifying")
      ? 60
      : 300;

  try {
    const data = await fetchJolpicaLive(normalized, ttl, false);

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": `public, s-maxage=${ttl}, stale-while-revalidate=300`,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch Jolpica feed";
    // Jolpica may return 404 or Cloudflare 403/429 before Round 1 results exist
    if (message.includes("HTTP 404") || message.includes("HTTP 403") || message.includes("HTTP 429")) {
      return NextResponse.json(
        {
          MRData: {
            RaceTable: { season: String(SEASON_YEAR), Races: [] },
            StandingsTable: { season: String(SEASON_YEAR), StandingsLists: [] },
            DriverTable: { season: String(SEASON_YEAR), Drivers: [] },
          },
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
