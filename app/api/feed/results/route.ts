import { NextResponse } from "next/server";
import { getDynamicGrandPrixList } from "@/lib/grand-prix";
import { PRO_DRIVERS } from "@/lib/drivers";
import { jolpica } from "@/lib/api/jolpica";

export const revalidate = 1800; // Cache for 30 minutes

export async function GET() {
  let liveRaces: any[] = [];
  try {
    liveRaces = await jolpica.getRaces("current");
  } catch {}

  const dynamicRaces = getDynamicGrandPrixList(liveRaces);

  const payload = {
    title: "Formula 1 Telemetry Public Results & Standings Feed",
    description: "Official 2026 World Championship race results, circuit telemetry benchmarks, and standings.",
    link: "https://www.formula1telemetry.com",
    lastUpdated: new Date().toISOString(),
    season: 2026,
    standings: {
      drivers: PRO_DRIVERS.map((d) => ({
        rank: d.championshipRank,
        name: d.name,
        code: d.code,
        number: d.number,
        constructor: d.constructorName,
        points: d.seasonPoints,
        paceOffsetKmH: d.speedOffset,
        profileUrl: `https://www.formula1telemetry.com/drivers/${d.id}`,
      })),
    },
    races: dynamicRaces.filter((gp) => gp.round > 0).map((gp) => ({
      round: gp.round,
      name: gp.name,
      circuit: gp.circuitName,
      country: gp.country,
      date: gp.date,
      time: gp.time || "14:00:00Z",
      status: gp.status,
      winner: gp.result?.winner || null,
      winningTeam: gp.result?.team || null,
      winningTime: gp.result?.winningTime || null,
      fastestLap: gp.result?.fastestLap || null,
      lapDistanceMeters: gp.lapDistanceMeters,
      totalLaps: gp.totalLaps,
      topSpeedTrapKmH: gp.topSpeedTrapKmH,
      drsZones: gp.drsZones,
      lapRecord: gp.lapRecord,
      raceUrl: `https://www.formula1telemetry.com/races/${gp.round}`,
      circuitUrl: `https://www.formula1telemetry.com/circuits/${gp.id}`,
    })),
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

