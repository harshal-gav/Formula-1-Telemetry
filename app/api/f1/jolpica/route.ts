import { NextRequest, NextResponse } from "next/server";
import { fetchJolpicaLive } from "@/lib/api/f1-live-server";

export const dynamic = "force-dynamic";

const ALLOWED_ENDPOINT_PATTERN =
  /^\/(current|\d{4})(\/(\d+|last))?\/?(results|qualifying|driverStandings|constructorStandings|pitstops|laps(\/\d+)?|drivers)?\.json(\?(limit=\d+|offset=\d+)(&(limit=\d+|offset=\d+))*)?$/;

export async function GET(req: NextRequest) {
  try {
    const endpoint = req.nextUrl.searchParams.get("endpoint") || "/current.json";
    const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

    if (!ALLOWED_ENDPOINT_PATTERN.test(normalized)) {
      return NextResponse.json({ error: "Unsupported Jolpica endpoint" }, { status: 400 });
    }

    const ttl = normalized.includes("driverStandings") || normalized.includes("results") || normalized.includes("qualifying")
      ? 600
      : 1800;
    const data = await fetchJolpicaLive(normalized, ttl, true);

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": `public, s-maxage=${ttl}, stale-while-revalidate=3600`,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to fetch Jolpica feed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
