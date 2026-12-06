import { NextResponse } from "next/server";
import { getLiveStandingsSnapshot, getSeasonRacesEnriched } from "@/lib/api/f1-live-server";

export const revalidate = 300; // Cache for 5 minutes

export async function GET() {
  const [standings, season] = await Promise.all([
    getLiveStandingsSnapshot(),
    getSeasonRacesEnriched(new Date()),
  ]);

  const payload = {
    title: "Formula 1 Telemetry Public Results & Standings Feed",
    description: "Official 2026 World Championship race results, circuit telemetry benchmarks, and standings.",
    link: "https://www.formula1telemetry.com",
    lastUpdated: new Date().toISOString(),
    season: 2026,
    standingsSource: standings.source,
    standings: {
      drivers: standings.drivers.map((d) => ({
        rank: d.championshipRank,
        name: d.name,
        code: d.code,
        number: d.number,
        constructor: d.constructorName,
        points: d.seasonPoints,
        wins: d.wins,
        paceOffsetKmH: d.speedOffset,
        profileUrl: `https://www.formula1telemetry.com/drivers/${d.id}`,
      })),
      constructors: standings.constructors,
    },
    races: season.races.map((gp) => ({
      round: gp.round,
      name: gp.name,
      circuit: gp.circuitName,
      country: gp.country,
      date: gp.date,
      time: gp.time || "14:00:00Z",
      status: gp.status,
      weekendStage: gp.weekendInfo?.stage || gp.status,
      weekendLabel: gp.weekendInfo?.label || gp.status.toUpperCase(),
      weekendDetail: gp.weekendInfo?.detail || null,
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
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
