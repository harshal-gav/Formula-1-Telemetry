import { NextResponse } from "next/server";
import { getLiveStandingsSnapshot, getSeasonRacesEnriched } from "@/lib/api/f1-live-server";
import { SEASON_YEAR } from "@/lib/season";

export const revalidate = 60; // Refresh every 60 seconds

export async function GET() {
  const [standings, season] = await Promise.all([
    getLiveStandingsSnapshot({ fresh: true }),
    getSeasonRacesEnriched(new Date(), { fresh: true }),
  ]);

  const payload = {
    title: "Formula 1 Telemetry Public Results & Standings Feed",
    description: `Official ${SEASON_YEAR} World Championship race results, circuit telemetry benchmarks, and standings.`,
    link: "https://www.formula1telemetry.com",
    lastUpdated: new Date().toISOString(),
    season: SEASON_YEAR,
    membership: {
      freeTier: "Calendar, Standings, Drivers, Teams, Circuits & Head-to-Head Comparisons ($0)",
      proTier: `${SEASON_YEAR} Pro Analytics Pass — 6 Pitwall Tools ($9.99/mo, cancel anytime, zero lock-in)`,
      pricingUrl: "https://www.formula1telemetry.com/pricing",
    },
    standingsSource: standings.source,
    standings: {
      drivers: standings.drivers.map((d) => ({
        rank: d.championshipRank,
        name: d.name,
        code: d.code,
        number: d.number,
        constructorId: d.constructorId,
        constructor: d.constructorName,
        teamColor: d.teamColor,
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
      sprintWeekend: Boolean(gp.sprintWeekend),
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
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
