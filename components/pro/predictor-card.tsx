"use client";

import { useState, useMemo } from "react";
import { useGP } from "@/context/gp-context";
import { useProSession } from "@/hooks/use-pro-telemetry";
import { useDriverStandings } from "@/hooks/use-jolpica";
import { PRO_DRIVERS } from "@/lib/drivers";
import { SEASON_YEAR } from "@/lib/season";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  predictRaceOutcomes,
  DriverPredictionInput,
  CircuitContext,
  PredictionResult,
} from "@/lib/prediction/model";
import { QualifyingGridEntry } from "@/lib/api/telemetry-types";
import { GrandPrixCircuit } from "@/lib/grand-prix";
import { Sparkles, AlertCircle, Search, Loader2, CheckCircle2 } from "lucide-react";

function buildGridInputForCircuit(
  circuit: GrandPrixCircuit,
  realQuali: QualifyingGridEntry[],
  liveStandings: Array<{
    Driver: { code?: string; permanentNumber?: string };
    position: string;
    points: string;
  }> = []
): DriverPredictionInput[] {
  const standingsByDriver = new Map<string, { rank: number; points: number }>();
  for (const row of liveStandings) {
    const rank = parseInt(row.position, 10) || 15;
    const points = parseFloat(row.points) || 0;
    if (row.Driver?.code) standingsByDriver.set(row.Driver.code.toUpperCase(), { rank, points });
    if (row.Driver?.permanentNumber) standingsByDriver.set(`#${row.Driver.permanentNumber}`, { rank, points });
  }

  if (realQuali.length > 0) {
    return realQuali.map((q) => {
      const pro = PRO_DRIVERS.find((p) => p.code === q.code || p.number === q.driverNumber);
      const liveEntry =
        standingsByDriver.get(q.code.toUpperCase()) ||
        standingsByDriver.get(`#${q.driverNumber}`);
      return {
        driverId: pro?.id || q.code.toLowerCase(),
        driverName: q.fullName,
        driverNumber: String(q.driverNumber),
        constructorId: q.constructorId || pro?.constructorId || "unknown",
        constructorName: q.constructorName,
        gridPosition: q.gridPosition,
        qualifyingGapToPoleSeconds: q.gapToPoleSeconds,
        seasonPoints: liveEntry?.points ?? pro?.seasonPoints ?? 0,
        driverChampionshipRank: liveEntry?.rank ?? pro?.championshipRank ?? 15,
      };
    });
  }

  const isPower = circuit.fullThrottlePercent > 70;
  const isStreetOrTight = circuit.overtakingDifficulty === "High";

  const driversWithQuali = PRO_DRIVERS.slice(0, 22).map((driver) => {
    const liveEntry =
      standingsByDriver.get(driver.code.toUpperCase()) ||
      standingsByDriver.get(`#${driver.number}`);
    const rank = liveEntry?.rank ?? driver.championshipRank;
    const points = liveEntry?.points ?? driver.seasonPoints;
    let delta = (rank - 1) * 0.042 + driver.speedOffset * -0.06;
    if (isPower && (driver.constructorId === "red_bull" || driver.constructorId === "ferrari")) {
      delta -= 0.06;
    } else if (isStreetOrTight && driver.constructorId === "mclaren") {
      delta -= 0.07;
    }
    const roundVariance = ((driver.number * 3 + circuit.round * 7) % 11 - 5) * 0.015;
    delta += roundVariance;
    return { driver, rank, points, delta: Math.max(0, delta) };
  });

  driversWithQuali.sort((a, b) => a.delta - b.delta);
  const poleDelta = driversWithQuali[0].delta;

  return driversWithQuali.map((item, idx) => ({
    driverId: item.driver.id,
    driverName: item.driver.name,
    driverNumber: String(item.driver.number),
    constructorId: item.driver.constructorId,
    constructorName: item.driver.constructorName,
    gridPosition: idx + 1,
    qualifyingGapToPoleSeconds: Number((item.delta - poleDelta).toFixed(3)),
    seasonPoints: item.points,
    driverChampionshipRank: item.rank,
  }));
}

export function PredictorCard() {
  const { selectedGP, allGPs, setSelectedGPId } = useGP();
  const [driverSearch, setDriverSearch] = useState<string>("");

  const { data: sessionData, isLoading } = useProSession(
    selectedGP.id,
    selectedGP.round,
    "auto",
    true
  );
  const { data: liveDriverStandings } = useDriverStandings(String(SEASON_YEAR));

  const nextUpcomingGP = useMemo(
    () => allGPs.find((gp) => gp.status === "upcoming" || gp.status === "live") || null,
    [allGPs]
  );

  const realQuali = sessionData?.qualifyingGrid || [];
  const raceResults = sessionData?.raceResults || [];
  const hasRealQuali = realQuali.length > 0;

  const circuit: CircuitContext = useMemo(
    () => ({
      circuitId: selectedGP.id,
      circuitName: selectedGP.circuitName,
      overtakingDifficulty: selectedGP.overtakingDifficulty,
      safetyCarProbability: selectedGP.safetyCarProbability,
      totalLaps: selectedGP.totalLaps,
      fullThrottlePercent: selectedGP.fullThrottlePercent,
      topSpeedTrapKmH: selectedGP.topSpeedTrapKmH,
      turns: selectedGP.turns,
    }),
    [selectedGP]
  );

  const gridInput = useMemo(
    () => buildGridInputForCircuit(selectedGP, realQuali, liveDriverStandings || []),
    [selectedGP, realQuali, liveDriverStandings]
  );

  const predictions: PredictionResult[] = useMemo(
    () => predictRaceOutcomes(gridInput, circuit),
    [gridInput, circuit]
  );

  const probabilityChartData = useMemo(() => {
    return predictions.slice(0, 10).map((p) => {
      const code = p.driverName.split(" ").pop()?.slice(0, 3).toUpperCase() || p.driverId.toUpperCase();
      return {
        name: code,
        win: p.winProbability,
        podium: p.podiumProbability,
        top10: p.top10Probability,
      };
    });
  }, [predictions]);

  const actualByNumberOrName = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of raceResults) {
      map.set(r.fullName.toLowerCase(), r.position);
      if (r.driverNumber) map.set(`#${r.driverNumber}`, r.position);
    }
    return map;
  }, [raceResults]);

  const isUpcoming = selectedGP.status === "upcoming";

  const filteredPredictions = useMemo(() => {
    if (!driverSearch) return predictions;
    const term = driverSearch.toLowerCase();
    return predictions.filter(
      (p) =>
        p.driverName.toLowerCase().includes(term) ||
        p.constructorName.toLowerCase().includes(term)
    );
  }, [predictions, driverSearch]);

  return (
    <Card className="border-zinc-800 bg-carbon-900/95 shadow-2xl">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                {isUpcoming ? "Pre-Race Outcome Predictor" : "Grand Prix Outcome Model"}
              </CardTitle>
              <Badge
                variant={hasRealQuali ? "secondary" : "racing"}
                className={`text-[10px] font-mono uppercase ${
                  hasRealQuali ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : ""
                }`}
              >
                {hasRealQuali ? "REAL QUALIFYING GRID SEEDED" : `FORM MODEL • R${selectedGP.round}`}
              </Badge>
              <Badge variant="outline" className="text-[10px] font-mono text-zinc-400">
                {predictions.length} DRIVERS
              </Badge>
            </div>
            <CardDescription className="text-xs text-zinc-400 mt-1">
              {hasRealQuali
                ? `Anchored on official ${selectedGP.name} qualifying grid & pole sector gaps combined with championship pace weights.`
                : `Statistical probability model weighing championship form, simulated qualifying gaps, and ${selectedGP.circuitName}'s overtaking index.`}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-zinc-950 p-1.5 px-3 rounded-lg border border-zinc-800 text-xs font-mono shrink-0">
            <span className="text-zinc-500">Track:</span>
            <span className="text-white font-bold">{circuit.circuitName}</span>
            <Badge variant="outline" className="text-[10px]">
              {circuit.overtakingDifficulty} Overtake Delta
            </Badge>
          </div>
        </div>

        {isLoading && (
          <div className="mt-2 flex items-center gap-2 text-xs font-mono text-amber-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Syncing official qualifying grid &amp; session form...
          </div>
        )}

        {nextUpcomingGP && nextUpcomingGP.id !== selectedGP.id && (
          <div className="mt-3 p-2.5 px-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-amber-200">
              Viewing historical forecast for Round {selectedGP.round}. Upcoming event available: <strong>R{nextUpcomingGP.round} {nextUpcomingGP.name}</strong>.
            </span>
            <button
              onClick={() => setSelectedGPId(nextUpcomingGP.id)}
              className="px-2.5 py-1 rounded bg-amber-400 text-black font-bold hover:bg-amber-300 transition-colors cursor-pointer"
            >
              Forecast R{nextUpcomingGP.round} {nextUpcomingGP.name}
            </button>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Top 3 Podium Favorite Highlight */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {predictions.slice(0, 3).map((pred, i) => {
            const actualPos = actualByNumberOrName.get(pred.driverName.toLowerCase());
            return (
              <div
                key={pred.driverId}
                className={`p-4 rounded-xl border relative overflow-hidden flex flex-col justify-between ${
                  i === 0
                    ? "bg-gradient-to-br from-amber-500/10 via-carbon-950 to-carbon-900 border-amber-500/40 shadow-lg shadow-amber-500/5"
                    : "bg-carbon-950/80 border-zinc-800"
                }`}
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-extrabold text-xs font-mono ${
                        i === 0
                          ? "bg-amber-400 text-black shadow-md shadow-amber-400/40"
                          : i === 1
                          ? "bg-zinc-200 text-black"
                          : "bg-amber-700 text-white"
                      }`}
                    >
                      P{pred.predictedPosition}
                    </span>
                    <div>
                      <h4 className="font-extrabold text-sm text-white">{pred.driverName}</h4>
                      <span className="text-[11px] text-zinc-400 font-mono">{pred.constructorName}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={i === 0 ? "racing" : "secondary"} className="text-[10px] font-mono">
                      GRID P{pred.gridPosition}
                    </Badge>
                    {actualPos && (
                      <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Actual P{actualPos}
                      </span>
                    )}
                  </div>
                </div>

                {/* Probability Bars */}
                <div className="mt-4 space-y-2 font-mono text-xs">
                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Win Chance:</span>
                      <span className="font-bold text-white">{pred.winProbability}%</span>
                    </div>
                    <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-racing-red rounded-full transition-all duration-500"
                        style={{ width: `${pred.winProbability}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Podium (Top 3):</span>
                      <span className="font-bold text-emerald-400">{pred.podiumProbability}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${pred.podiumProbability}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-zinc-800/80 text-[10px] text-zinc-400 space-y-1">
                  {pred.keyFactors.slice(0, 2).map((factor, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 truncate">
                      <span className="w-1 h-1 rounded-full bg-amber-400 shrink-0" />
                      <span className="truncate">{factor}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Visual Win & Podium Probability Distribution Chart */}
        <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="font-bold text-white">Top-10 Contenders Win &amp; Podium Probability (%)</span>
            <span className="text-[11px] text-zinc-400">{selectedGP.name}</span>
          </div>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={probabilityChartData} margin={{ top: 8, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0b0d14",
                    borderColor: "#27272a",
                    borderRadius: "8px",
                    fontSize: "12px",
                    fontFamily: "monospace",
                  }}
                  formatter={(val: any, name: any) => [`${val}%`, name]}
                />
                <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "monospace" }} />
                <Bar dataKey="win" name="Win %" fill="#e10600" radius={[4, 4, 0, 0]} />
                <Bar dataKey="podium" name="Podium %" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="top10" name="Top 10 %" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Detailed Prediction Table */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-mono font-bold text-white">
              Full Predicted Classification ({filteredPredictions.length} Drivers)
            </span>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Find driver / team..."
                value={driverSearch}
                onChange={(e) => setDriverSearch(e.target.value)}
                className="pl-8 pr-3 py-1 bg-zinc-950 border border-zinc-800 rounded text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-racing-red w-48"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-zinc-800">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-zinc-950 text-zinc-400 text-[11px] uppercase tracking-wider border-b border-zinc-800">
                <tr>
                  <th className="py-2.5 px-3">Predicted</th>
                  <th className="py-2.5 px-3">Driver</th>
                  <th className="py-2.5 px-3">Team</th>
                  <th className="py-2.5 px-3 text-center">Grid Slot</th>
                  {raceResults.length > 0 && <th className="py-2.5 px-3 text-center">Actual</th>}
                  <th className="py-2.5 px-3 text-right">Win %</th>
                  <th className="py-2.5 px-3 text-right">Podium %</th>
                  <th className="py-2.5 px-3 text-right">Top 10 %</th>
                  <th className="py-2.5 px-3 text-right">Est. Gap</th>
                  <th className="py-2.5 px-3">Primary Factor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {filteredPredictions.map((p) => {
                  const actualPos = actualByNumberOrName.get(p.driverName.toLowerCase());
                  return (
                    <tr key={p.driverId} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="py-2.5 px-3 font-bold text-white">P{p.predictedPosition}</td>
                      <td className="py-2.5 px-3 text-white font-medium">{p.driverName}</td>
                      <td className="py-2.5 px-3 text-zinc-400">{p.constructorName}</td>
                      <td className="py-2.5 px-3 text-center text-zinc-300">P{p.gridPosition}</td>
                      {raceResults.length > 0 && (
                        <td className="py-2.5 px-3 text-center font-bold text-emerald-400">
                          {actualPos ? `P${actualPos}` : "-"}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-right text-amber-400 font-bold">{p.winProbability}%</td>
                      <td className="py-2.5 px-3 text-right text-emerald-400">{p.podiumProbability}%</td>
                      <td className="py-2.5 px-3 text-right text-zinc-300">{p.top10Probability}%</td>
                      <td className="py-2.5 px-3 text-right text-zinc-400">{p.predictedGapToWinner}</td>
                      <td className="py-2.5 px-3 text-zinc-400 text-[11px] truncate max-w-xs">
                        {p.keyFactors[0] || "Baseline qualification pace"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-zinc-950/80 border border-zinc-800/80 flex items-start gap-3 text-xs text-zinc-400">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-semibold text-zinc-300 block">
              Statistical Estimation Disclaimer
            </span>
            <p className="text-[11px] leading-relaxed">
              Probabilities combine qualifying grid deltas, championship pace multipliers, and track overtaking profiles.
              Formula 1 races involve unpredictable events (safety cars, weather, mechanical failures); outputs are estimates only.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
