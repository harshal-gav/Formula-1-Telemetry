"use client";

import { useState, useMemo, useEffect } from "react";
import { useGP } from "@/context/gp-context";
import { useProSession } from "@/hooks/use-pro-telemetry";
import { PRO_DRIVERS } from "@/lib/drivers";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  calculateRaceStrategies,
  simulateLapDegradation,
  COMPOUND_PROFILES,
} from "@/lib/strategy/calculator";
import { formatLapTimeSec } from "@/lib/api/openf1-utils";
import { Disc3, Timer, Filter, Loader2, BarChart3 } from "lucide-react";

interface DriverStintDisplay {
  driverNumber: number;
  driverName: string;
  code: string;
  teamName: string;
  teamColor: string;
  stints: Array<{
    compound: string;
    startLap: number;
    endLap: number;
    tyreAgeAtStart: number;
  }>;
}

function getCompoundStyle(compound: string) {
  switch (compound.toUpperCase()) {
    case "SOFT":
      return "bg-red-600 text-white border-red-400";
    case "MEDIUM":
      return "bg-amber-400 text-black border-amber-300 font-bold";
    case "HARD":
      return "bg-zinc-100 text-black border-white font-bold";
    case "INTERMEDIATE":
      return "bg-emerald-500 text-black border-emerald-300 font-bold";
    case "WET":
      return "bg-blue-500 text-white border-blue-300 font-bold";
    default:
      return "bg-zinc-700 text-white border-zinc-500";
  }
}

export function StintVisualizer({ totalLaps: propTotalLaps }: { totalLaps?: number }) {
  const { selectedGP } = useGP();
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>("ALL");
  const [showAllDrivers, setShowAllDrivers] = useState<boolean>(false);
  const [chartView, setChartView] = useState<"pace" | "usage">("pace");

  useEffect(() => {
    setSelectedTeamFilter("ALL");
  }, [selectedGP.id]);

  // Prefer Race session for stints when available; otherwise auto-resolve weekend session
  const { data: sessionData, isLoading } = useProSession(
    selectedGP.id,
    selectedGP.round,
    "auto"
  );

  const hasRealStints = (sessionData?.stints?.length || 0) > 0;
  const totalLaps = propTotalLaps || sessionData?.totalLaps || selectedGP.totalLaps;
  const drivers = sessionData?.drivers || [];

  // Build per-driver stint bars from real OpenF1 stints, or circuit-calibrated projection
  const allDriverStints: DriverStintDisplay[] = useMemo(() => {
    if (hasRealStints && sessionData) {
      const byDriver = new Map<number, DriverStintDisplay["stints"]>();
      for (const s of sessionData.stints) {
        if (!byDriver.has(s.driverNumber)) byDriver.set(s.driverNumber, []);
        byDriver.get(s.driverNumber)!.push({
          compound: s.compound,
          startLap: s.lapStart,
          endLap: Math.max(s.lapStart, s.lapEnd),
          tyreAgeAtStart: s.tyreAgeAtStart || 0,
        });
      }

      return drivers
        .filter((d) => byDriver.has(d.driverNumber))
        .map((d) => ({
          driverNumber: d.driverNumber,
          driverName: d.fullName,
          code: d.code,
          teamName: d.teamName,
          teamColor: d.teamColor,
          stints: (byDriver.get(d.driverNumber) || []).sort((a, b) => a.startLap - b.startLap),
        }));
    }

    // Fallback projection when GP hasn't raced yet
    const isHighDeg = totalLaps > 60 || selectedGP.overtakingDifficulty === "Low";
    return PRO_DRIVERS.slice(0, 20).map((d, idx) => {
      const pos = idx + 1;
      let stints: DriverStintDisplay["stints"] = [];
      if (pos % 5 === 2) {
        const s1 = Math.max(12, Math.round(totalLaps * 0.28));
        stints = [
          { compound: "SOFT", startLap: 1, endLap: s1, tyreAgeAtStart: 0 },
          { compound: "HARD", startLap: s1 + 1, endLap: totalLaps, tyreAgeAtStart: 0 },
        ];
      } else if (pos % 4 === 3 || (isHighDeg && pos % 3 === 0)) {
        const s1 = Math.round(totalLaps * 0.34);
        const s2 = Math.round(totalLaps * 0.7);
        stints = [
          { compound: "MEDIUM", startLap: 1, endLap: s1, tyreAgeAtStart: 0 },
          { compound: "HARD", startLap: s1 + 1, endLap: s2, tyreAgeAtStart: 0 },
          { compound: pos % 2 === 0 ? "SOFT" : "MEDIUM", startLap: s2 + 1, endLap: totalLaps, tyreAgeAtStart: 0 },
        ];
      } else {
        const s1 = Math.round(totalLaps * 0.43);
        stints = [
          { compound: "MEDIUM", startLap: 1, endLap: s1, tyreAgeAtStart: 0 },
          { compound: "HARD", startLap: s1 + 1, endLap: totalLaps, tyreAgeAtStart: 0 },
        ];
      }

      return {
        driverNumber: d.number,
        driverName: d.name,
        code: d.code,
        teamName: d.constructorName,
        teamColor: d.teamColor,
        stints,
      };
    });
  }, [hasRealStints, sessionData, drivers, totalLaps, selectedGP.overtakingDifficulty]);

  const teams = useMemo(() => {
    const list = Array.from(new Set(allDriverStints.map((d) => d.teamName)));
    return ["ALL", ...list];
  }, [allDriverStints]);

  const filteredDriverStints = useMemo(() => {
    const list =
      selectedTeamFilter === "ALL"
        ? allDriverStints
        : allDriverStints.filter((d) => d.teamName === selectedTeamFilter);
    return showAllDrivers || selectedTeamFilter !== "ALL" ? list : list.slice(0, 10);
  }, [allDriverStints, selectedTeamFilter, showAllDrivers]);

  // Multi-compound pace & degradation curve (real OpenF1 stint pace vs tyre age + model)
  const { multiCompoundCurve, observedCompounds } = useMemo(() => {
    const maxAge = Math.min(40, Math.max(20, Math.round(totalLaps * 0.65)));

    // Compute real observed fuel-corrected pace per tyre age for each compound when race laps exist
    if (hasRealStints && sessionData?.session?.isRace && sessionData.laps.length > 0) {
      const buckets: Record<string, Map<number, number[]>> = {
        SOFT: new Map(),
        MEDIUM: new Map(),
        HARD: new Map(),
      };

      const validLaps = sessionData.laps.filter(
        (l) => l.lapDuration && l.lapDuration > 0 && !l.isPitOutLap
      );
      const sortedDurations = validLaps.map((l) => l.lapDuration!).sort((a, b) => a - b);
      const medianLap = sortedDurations[Math.floor(sortedDurations.length / 2)] || selectedGP.baseLapTimeSeconds;
      const maxValid = medianLap * 1.1;

      for (const lap of validLaps) {
        if (lap.lapDuration! > maxValid) continue;
        const stint = sessionData.stints.find(
          (s) =>
            s.driverNumber === lap.driverNumber &&
            lap.lapNumber >= s.lapStart &&
            lap.lapNumber <= s.lapEnd
        );
        if (!stint) continue;
        const comp = stint.compound.toUpperCase();
        if (!buckets[comp]) continue;

        const tyreAge = lap.lapNumber - stint.lapStart + 1 + (stint.tyreAgeAtStart || 0);
        if (tyreAge < 1 || tyreAge > maxAge) continue;

        // Fuel-load adjustment (+0.055s/lap from start) so tyre degradation slope is visible
        const fuelCorrected = lap.lapDuration! + (totalLaps - lap.lapNumber) * 0.03;
        if (!buckets[comp].has(tyreAge)) buckets[comp].set(tyreAge, []);
        buckets[comp].get(tyreAge)!.push(fuelCorrected);
      }

      const present = (["SOFT", "MEDIUM", "HARD"] as const).filter(
        (c) => buckets[c].size >= 3
      );

      if (present.length > 0) {
        const points: Array<Record<string, number>> = [];
        for (let age = 1; age <= maxAge; age++) {
          const row: Record<string, number> = { age };
          for (const comp of present) {
            const arr = buckets[comp].get(age);
            if (arr && arr.length > 0) {
              const avg = arr.reduce((s, v) => s + v, 0) / arr.length;
              row[comp] = Number(avg.toFixed(3));
            }
          }
          if (Object.keys(row).length > 1) points.push(row);
        }
        return { multiCompoundCurve: points, observedCompounds: present };
      }
    }

    // Circuit-calibrated 3-compound comparison curve (Soft vs Medium vs Hard lap times)
    const soft = simulateLapDegradation("SOFT", maxAge, selectedGP.baseLapTimeSeconds);
    const med = simulateLapDegradation("MEDIUM", maxAge, selectedGP.baseLapTimeSeconds);
    const hard = simulateLapDegradation("HARD", maxAge, selectedGP.baseLapTimeSeconds);

    const points = Array.from({ length: maxAge }, (_, i) => ({
      age: i + 1,
      SOFT: soft[i].lapTime,
      MEDIUM: med[i].lapTime,
      HARD: hard[i].lapTime,
    }));

    return {
      multiCompoundCurve: points,
      observedCompounds: ["SOFT", "MEDIUM", "HARD"] as const,
    };
  }, [hasRealStints, sessionData, totalLaps, selectedGP.baseLapTimeSeconds]);

  // Compound usage distribution BarChart data
  const compoundUsageStats = useMemo(() => {
    const counts = new Map<string, { laps: number; stints: number; maxStint: number }>();
    for (const d of allDriverStints) {
      for (const s of d.stints) {
        const comp = s.compound.toUpperCase();
        const len = s.endLap - s.startLap + 1;
        const prev = counts.get(comp) || { laps: 0, stints: 0, maxStint: 0 };
        counts.set(comp, {
          laps: prev.laps + len,
          stints: prev.stints + 1,
          maxStint: Math.max(prev.maxStint, len),
        });
      }
    }
    return Array.from(counts.entries()).map(([compound, stat]) => ({
      compound,
      totalLaps: stat.laps,
      avgStintLaps: Number((stat.laps / Math.max(1, stat.stints)).toFixed(1)),
      maxStintLaps: stat.maxStint,
    }));
  }, [allDriverStints]);

  const strategies = useMemo(
    () => calculateRaceStrategies(totalLaps, selectedGP.baseLapTimeSeconds, selectedGP.pitLaneDeltaSeconds),
    [totalLaps, selectedGP.baseLapTimeSeconds, selectedGP.pitLaneDeltaSeconds]
  );

  const isUpcoming = selectedGP.status === "upcoming";

  return (
    <div className="space-y-6">
      {/* 1. Stint Strategy Timeline */}
      <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                  <Disc3 className="w-5 h-5 text-amber-400" />
                  {hasRealStints
                    ? `Official ${sessionData?.session?.sessionName} Tyre Stints`
                    : "Projected Tyre Stints & Pit Breakdown"}
                </CardTitle>
                <Badge
                  variant={hasRealStints ? "secondary" : "racing"}
                  className={`text-[10px] font-mono uppercase ${
                    hasRealStints ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : ""
                  }`}
                >
                  {hasRealStints ? "OPENF1 OFFICIAL STINTS" : "PRE-RACE PROJECTION"}
                </Badge>
              </div>
              <CardDescription className="text-xs text-zinc-400 mt-1">
                {hasRealStints
                  ? `Actual tyre compounds, stint lengths, and pit stop timing across ${totalLaps} laps at ${selectedGP.circuitName}.`
                  : `Simulated stint distribution over ${totalLaps} laps for ${selectedGP.circuitName}.`}
              </CardDescription>
            </div>

            {/* Compound Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-zinc-400 shrink-0">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Soft
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Medium
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-white inline-block" /> Hard
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Inter
              </span>
            </div>
          </div>

          {/* Team Filter selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-2 border-t border-zinc-800/60">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1">
              <Filter className="w-3.5 h-3.5 text-zinc-500 shrink-0 mr-1" />
              {teams.map((t) => (
                <button
                  key={t}
                  onClick={() => setSelectedTeamFilter(t)}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-mono shrink-0 cursor-pointer transition-colors ${
                    selectedTeamFilter === t
                      ? "bg-zinc-700 text-white font-bold"
                      : "bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {selectedTeamFilter === "ALL" && allDriverStints.length > 10 && (
              <button
                onClick={() => setShowAllDrivers(!showAllDrivers)}
                className="text-[11px] font-mono text-racing-cyan hover:underline shrink-0 cursor-pointer"
              >
                {showAllDrivers ? "Show Top 10" : `Show All ${allDriverStints.length} Drivers`}
              </button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="py-16 flex items-center justify-center text-xs font-mono text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-amber-400" />
              Loading official tyre stint data...
            </div>
          ) : (
            <>
              {filteredDriverStints.map((driver) => {
                const maxLapForDriver = Math.max(
                  totalLaps,
                  ...driver.stints.map((s) => s.endLap)
                );
                return (
                  <div key={driver.driverNumber} className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs font-mono">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-1.5 h-4 rounded-full"
                          style={{ backgroundColor: driver.teamColor }}
                        />
                        <span className="font-bold text-white">{driver.driverName}</span>
                        <span className="text-zinc-500">#{driver.driverNumber}</span>
                      </div>
                      <span className="text-zinc-500 text-[11px]">{driver.teamName}</span>
                    </div>

                    <div className="w-full h-7 bg-zinc-950 rounded-lg p-0.5 flex gap-0.5 relative overflow-visible border border-zinc-800/80">
                      {driver.stints.map((stint, idx) => {
                        const stintLaps = Math.max(1, stint.endLap - stint.startLap + 1);
                        const percentage = (stintLaps / maxLapForDriver) * 100;

                        return (
                          <div
                            key={idx}
                            style={{ width: `${percentage}%` }}
                            className={`h-full rounded flex items-center justify-between px-2 text-[10px] font-mono border ${getCompoundStyle(
                              stint.compound
                            )} relative group`}
                          >
                            <span className="truncate">
                              {stint.compound[0]}
                              {stint.tyreAgeAtStart > 0 ? "*" : ""}
                            </span>
                            <span className="opacity-90">{stintLaps}L</span>

                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-30 bg-zinc-900 border border-zinc-700 text-white text-[10px] rounded p-2 shadow-xl whitespace-nowrap">
                              <p className="font-bold">
                                Stint {idx + 1}: {stint.compound}
                              </p>
                              <p>
                                Laps {stint.startLap}–{stint.endLap} ({stintLaps} laps)
                              </p>
                              <p className="text-amber-400">
                                {stint.tyreAgeAtStart > 0
                                  ? `Used tyre (${stint.tyreAgeAtStart}L age at start)`
                                  : "Fresh tyre set"}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-between text-[10px] font-mono text-zinc-500 pt-2 px-1 border-t border-zinc-800/60">
                <span>Lap 1</span>
                <span>Lap {Math.round(totalLaps * 0.25)}</span>
                <span>Lap {Math.round(totalLaps * 0.5)}</span>
                <span>Lap {Math.round(totalLaps * 0.75)}</span>
                <span>Lap {totalLaps}</span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* 2. Multi-Compound Pace Comparison & Usage Analytics */}
      <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                {chartView === "pace" ? (
                  <Timer className="w-5 h-5 text-racing-cyan" />
                ) : (
                  <BarChart3 className="w-5 h-5 text-amber-400" />
                )}
                {chartView === "pace"
                  ? "Multi-Compound Pace & Crossover Curve"
                  : "Compound Usage & Average Stint Length"}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                {chartView === "pace"
                  ? hasRealStints && sessionData?.session?.isRace
                    ? `Observed fuel-corrected race pace across tyre age at ${selectedGP.circuitName} (Soft vs Medium vs Hard).`
                    : `Compound pace crossover projection for ${selectedGP.circuitName} (${selectedGP.weather.trackTemp}°C track temp).`
                  : "Average stint duration, maximum stint length, and total laps run per compound across the grid."}
              </CardDescription>
            </div>

            <div className="flex items-center gap-1 p-1 bg-zinc-950 rounded-lg border border-zinc-800 shrink-0">
              <Button
                variant={chartView === "pace" ? "default" : "ghost"}
                size="sm"
                onClick={() => setChartView("pace")}
                className="h-7 text-xs font-mono"
              >
                Compound Pace
              </Button>
              <Button
                variant={chartView === "usage" ? "default" : "ghost"}
                size="sm"
                onClick={() => setChartView("usage")}
                className="h-7 text-xs font-mono"
              >
                Stint Lengths
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {chartView === "pace" ? (
            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={multiCompoundCurve} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#22273d" />
                  <XAxis dataKey="age" stroke="#64748b" fontSize={11} tickFormatter={(v) => `${v}L`} />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    domain={["auto", "auto"]}
                    tickFormatter={(v) => formatLapTimeSec(Number(v))}
                    width={62}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b0d14",
                      borderColor: "#27272a",
                      borderRadius: "8px",
                      fontSize: "12px",
                      fontFamily: "monospace",
                    }}
                    labelFormatter={(age) => `Tyre Age: ${age} Laps`}
                    formatter={(val: any, name: any) => [formatLapTimeSec(Number(val)), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "monospace" }} />
                  {observedCompounds.includes("SOFT") && (
                    <Line
                      type="monotone"
                      dataKey="SOFT"
                      name="SOFT"
                      stroke={COMPOUND_PROFILES.SOFT.color}
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                  )}
                  {observedCompounds.includes("MEDIUM") && (
                    <Line
                      type="monotone"
                      dataKey="MEDIUM"
                      name="MEDIUM"
                      stroke={COMPOUND_PROFILES.MEDIUM.color}
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                  )}
                  {observedCompounds.includes("HARD") && (
                    <Line
                      type="monotone"
                      dataKey="HARD"
                      name="HARD"
                      stroke={COMPOUND_PROFILES.HARD.color}
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compoundUsageStats} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#22273d" />
                  <XAxis dataKey="compound" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => `${v}L`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b0d14",
                      borderColor: "#27272a",
                      borderRadius: "8px",
                      fontSize: "12px",
                      fontFamily: "monospace",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "monospace" }} />
                  <Bar dataKey="avgStintLaps" name="Avg Stint (Laps)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="maxStintLaps" name="Longest Stint (Laps)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Compound Summary Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-zinc-800 text-xs font-mono">
            {(["SOFT", "MEDIUM", "HARD"] as const).map((comp) => {
              const stat = compoundUsageStats.find((c) => c.compound === comp);
              return (
                <div key={comp} className="p-2.5 rounded bg-carbon-950/60 border border-zinc-800">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400 font-bold">{comp}</span>
                    <span className="text-[10px] text-zinc-500">
                      Cliff ~L{COMPOUND_PROFILES[comp].cliffLap}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-white block mt-1">
                    {stat ? `${stat.avgStintLaps}L avg (max ${stat.maxStintLaps}L)` : `+${COMPOUND_PROFILES[comp].degPerLapSeconds.toFixed(3)}s / lap`}
                  </span>
                  <span className="text-[10px] text-zinc-500 block">
                    {stat ? `${stat.totalLaps} total laps across field` : `Base offset +${COMPOUND_PROFILES[comp].basePaceOffsetSeconds.toFixed(2)}s`}
                  </span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 3. Optimal Strategy Windows */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {strategies.map((strat) => (
          <Card key={strat.id} className="border-zinc-800 bg-carbon-900/90 shadow-md">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <Badge
                  variant={
                    strat.riskLevel === "Low"
                      ? "secondary"
                      : strat.riskLevel === "Medium"
                      ? "default"
                      : "destructive"
                  }
                  className="text-[10px]"
                >
                  {strat.riskLevel} Risk
                </Badge>
                <span className="text-xs font-mono text-zinc-400">{strat.stops}-Stop</span>
              </div>
              <CardTitle className="text-base font-bold text-white mt-1">{strat.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-zinc-400 text-xs leading-relaxed">{strat.description}</p>
              <div className="pt-2 border-t border-zinc-800/80 font-mono space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Pit Window:</span>
                  <span className="text-amber-400">Laps {strat.pitWindowLaps.join(" - ")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Pit Lane Loss:</span>
                  <span className="text-zinc-200">+{selectedGP.pitLaneDeltaSeconds}s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Undercut Potential:</span>
                  <span className="text-zinc-200">{strat.undercutPotential}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
