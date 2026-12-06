"use client";

import { useState, useMemo, useEffect } from "react";
import { useGP } from "@/context/gp-context";
import { useProSession } from "@/hooks/use-pro-telemetry";
import { formatLapTimeSec } from "@/lib/api/openf1-utils";
import { PRO_DRIVERS } from "@/lib/drivers";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProBadge } from "@/components/layout/pro-badge";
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
} from "recharts";
import { BarChart2, Plus, Check, Loader2, EyeOff, Eye } from "lucide-react";

const DISTINCT_PALETTE = [
  "#27F4D2",
  "#FF8000",
  "#E80020",
  "#3671C6",
  "#FACC15",
  "#A855F7",
  "#22C55E",
];

type LapChartMode = "pace" | "gap" | "sectors";

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export default function LapsProPage() {
  const { selectedGP } = useGP();
  const [sessionType, setSessionType] = useState<string>("auto");
  const [chartMode, setChartMode] = useState<LapChartMode>("pace");
  const [excludeOutliers, setExcludeOutliers] = useState<boolean>(true);
  const [selectedDriverNums, setSelectedDriverNums] = useState<number[]>([]);

  useEffect(() => {
    setSessionType("auto");
    setSelectedDriverNums([]);
  }, [selectedGP.id]);

  const { data: sessionData, isLoading } = useProSession(
    selectedGP.id,
    selectedGP.round,
    sessionType
  );

  const drivers = sessionData?.drivers || [];

  // Default to top 3 drivers of this session
  useEffect(() => {
    if (drivers.length > 0 && selectedDriverNums.length === 0) {
      setSelectedDriverNums(drivers.slice(0, Math.min(3, drivers.length)).map((d) => d.driverNumber));
    }
  }, [drivers, selectedDriverNums.length]);

  const activeDrivers = useMemo(() => {
    return drivers.filter((d) => selectedDriverNums.includes(d.driverNumber));
  }, [drivers, selectedDriverNums]);

  // Assign guaranteed distinct colors across selected lines even for teammates
  const driverColorMap = useMemo(() => {
    const used = new Set<string>();
    const map = new Map<number, string>();
    activeDrivers.forEach((d, idx) => {
      let c = d.teamColor.toUpperCase();
      if (used.has(c)) {
        c = DISTINCT_PALETTE.find((alt) => !used.has(alt.toUpperCase())) || DISTINCT_PALETTE[idx % DISTINCT_PALETTE.length];
      }
      used.add(c);
      map.set(d.driverNumber, c);
    });
    return map;
  }, [activeDrivers]);

  const toggleDriver = (driverNumber: number) => {
    if (selectedDriverNums.includes(driverNumber)) {
      if (selectedDriverNums.length > 1) {
        setSelectedDriverNums(selectedDriverNums.filter((n) => n !== driverNumber));
      }
    } else if (selectedDriverNums.length < 5) {
      setSelectedDriverNums([...selectedDriverNums, driverNumber]);
    } else {
      setSelectedDriverNums([...selectedDriverNums.slice(1), driverNumber]);
    }
  };

  const isRealOpenF1 = sessionData?.mode === "openf1" && (sessionData.laps?.length || 0) > 0;
  const startedSessions = (sessionData?.availableSessions || []).filter((s) => s.started);

  // Build Lap Pace Trajectory dataset (real OpenF1 or realistic fallback)
  const { paceChartData, yMin, yMax } = useMemo(() => {
    if (!isRealOpenF1 || !sessionData) {
      // Projected realistic race stint progression (unique per GP and driver)
      const rows: Array<Record<string, number>> = [];
      const totalLaps = selectedGP.totalLaps;
      const allVals: number[] = [];

      for (let lap = 1; lap <= totalLaps; lap++) {
        const row: Record<string, number> = { lap };
        activeDrivers.forEach((d, idx) => {
          const pro = PRO_DRIVERS.find((p) => p.code === d.code);
          const pit1 = Math.max(12, Math.round(totalLaps * (0.32 + idx * 0.04)));
          const stintLap = lap <= pit1 ? lap : lap - pit1;
          const fuelBurnGain = -lap * 0.045;
          const tyreDeg = stintLap * (lap <= pit1 ? 0.085 : 0.055);
          const paceOffset = (pro?.speedOffset ?? 0) * -0.14;
          const variance = Math.sin(lap * 0.7 + d.driverNumber) * 0.14;

          let t = selectedGP.baseLapTimeSeconds + paceOffset + fuelBurnGain + tyreDeg + variance;
          if (!excludeOutliers && lap === pit1) {
            t += selectedGP.pitLaneDeltaSeconds;
          }
          const val = Number(t.toFixed(3));
          row[`d_${d.driverNumber}`] = val;
          allVals.push(val);
        });
        rows.push(row);
      }

      const minV = allVals.length ? Math.floor(Math.min(...allVals) - 0.5) : 70;
      const maxV = allVals.length ? Math.ceil(Math.max(...allVals) + 0.5) : 100;
      return { paceChartData: rows, yMin: minV, yMax: maxV };
    }

    // Real OpenF1 Laps
    const validDurations = sessionData.laps
      .filter((l) => l.lapDuration && l.lapDuration > 0 && !l.isPitOutLap)
      .map((l) => l.lapDuration!);
    const baselineMedian = median(validDurations) || selectedGP.baseLapTimeSeconds;
    const outlierUpper = baselineMedian * 1.12;
    const outlierLower = baselineMedian * 0.85;

    const byLap = new Map<number, Record<string, number>>();
    const plottedVals: number[] = [];

    for (const lap of sessionData.laps) {
      if (!selectedDriverNums.includes(lap.driverNumber)) continue;
      if (!lap.lapDuration || lap.lapDuration <= 0) continue;

      if (excludeOutliers && (lap.isPitOutLap || lap.lapDuration > outlierUpper || lap.lapDuration < outlierLower)) {
        continue;
      }

      if (!byLap.has(lap.lapNumber)) {
        byLap.set(lap.lapNumber, { lap: lap.lapNumber });
      }
      const val = Number(lap.lapDuration.toFixed(3));
      byLap.get(lap.lapNumber)![`d_${lap.driverNumber}`] = val;
      plottedVals.push(val);
    }

    const rows = Array.from(byLap.values()).sort((a, b) => a.lap - b.lap);
    const minV = plottedVals.length ? Number((Math.min(...plottedVals) - 0.4).toFixed(1)) : 70;
    const maxV = plottedVals.length ? Number((Math.max(...plottedVals) + 0.4).toFixed(1)) : 110;
    return { paceChartData: rows, yMin: minV, yMax: maxV };
  }, [isRealOpenF1, sessionData, selectedDriverNums, excludeOutliers, selectedGP, activeDrivers]);

  // Build Gap-to-Leader Worm Chart from real ReplayFrames
  const gapChartData = useMemo(() => {
    if (!sessionData?.replayFrames || sessionData.replayFrames.length === 0) return [];
    return sessionData.replayFrames.map((frame) => {
      const row: Record<string, number> = { lap: frame.lap };
      for (const r of frame.rows) {
        if (selectedDriverNums.includes(r.driverNumber) && r.status === "RACING" && r.gapSeconds < 300) {
          row[`d_${r.driverNumber}`] = r.gapSeconds;
        }
      }
      return row;
    });
  }, [sessionData, selectedDriverNums]);

  // Build Sector & Pace Comparison BarChart
  const sectorBarData = useMemo(() => {
    return activeDrivers.map((d) => {
      const dLaps = (sessionData?.laps || []).filter(
        (l) => l.driverNumber === d.driverNumber && l.lapDuration && l.lapDuration > 0 && !l.isPitOutLap
      );
      const s1Best = dLaps.filter((l) => l.s1).map((l) => l.s1!);
      const s2Best = dLaps.filter((l) => l.s2).map((l) => l.s2!);
      const s3Best = dLaps.filter((l) => l.s3).map((l) => l.s3!);
      const durations = dLaps.map((l) => l.lapDuration!);

      return {
        code: d.code,
        bestLap: d.bestLapSeconds ? Number(d.bestLapSeconds.toFixed(3)) : 0,
        medianLap: durations.length ? Number(median(durations).toFixed(3)) : 0,
        s1: s1Best.length ? Number(Math.min(...s1Best).toFixed(3)) : 0,
        s2: s2Best.length ? Number(Math.min(...s2Best).toFixed(3)) : 0,
        s3: s3Best.length ? Number(Math.min(...s3Best).toFixed(3)) : 0,
        topTrap: Math.max(0, ...dLaps.map((l) => l.stSpeed || 0)),
      };
    });
  }, [activeDrivers, sessionData]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isRealOpenF1 ? "secondary" : "racing"} className={`text-xs ${isRealOpenF1 ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : ""}`}>
            {isRealOpenF1 ? `OFFICIAL ${sessionData?.session?.sessionName.toUpperCase()} LAPS` : "PROJECTED PACE MODEL"}
          </Badge>
          <ProBadge />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight uppercase flex items-center gap-2.5">
          <BarChart2 className="w-6 h-6 text-racing-cyan" />
          Lap Progression, Gap Trace &amp; Sector Pace
        </h1>
        <p className="text-xs text-zinc-400">
          {isRealOpenF1
            ? `Real lap-by-lap pace, pit-lap filtering, cumulative race gaps, and best sector splits across ${selectedGP.name}.`
            : `Projected stint pace consistency and tyre drop-off model across ${selectedGP.totalLaps} laps of the ${selectedGP.name}.`}
        </p>
      </div>

      {/* Driver Selection & Controls */}
      <div className="p-4 bg-carbon-900 border border-zinc-800 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono text-zinc-300 font-bold">
            Compare Drivers ({selectedDriverNums.length}/5 max):
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* Session Switcher */}
            {startedSessions.length > 0 && (
              <select
                aria-label="Select session"
                value={sessionType}
                onChange={(e) => {
                  setSessionType(e.target.value);
                  setSelectedDriverNums([]);
                }}
                className="bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1 text-xs font-mono text-white cursor-pointer"
              >
                <option value="auto">Auto ({sessionData?.session?.sessionName || "Best"})</option>
                {startedSessions.map((s) => (
                  <option key={s.sessionKey} value={s.sessionName}>
                    {s.sessionName}
                  </option>
                ))}
              </select>
            )}

            {/* Outlier Toggle */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setExcludeOutliers(!excludeOutliers)}
              className={`h-7 text-xs font-mono gap-1.5 ${
                excludeOutliers ? "border-emerald-500/40 text-emerald-300" : "text-zinc-400"
              }`}
            >
              {excludeOutliers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {excludeOutliers ? "Clean Pace (No Pit Spikes)" : "All Laps (Incl. Pit Spikes)"}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
          {drivers.map((driver) => {
            const isSelected = selectedDriverNums.includes(driver.driverNumber);
            const lineColor = driverColorMap.get(driver.driverNumber) || driver.teamColor;
            return (
              <button
                key={driver.driverNumber}
                onClick={() => toggleDriver(driver.driverNumber)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-all border cursor-pointer ${
                  isSelected
                    ? "bg-zinc-800 text-white font-bold border-zinc-500 shadow-sm"
                    : "bg-zinc-950 text-zinc-400 border-zinc-800/80 hover:bg-zinc-900"
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: lineColor }} />
                <span>
                  #{driver.driverNumber} {driver.code}
                </span>
                {driver.bestLapSeconds && (
                  <span className="text-[10px] text-zinc-500">{formatLapTimeSec(driver.bestLapSeconds)}</span>
                )}
                {isSelected ? <Check className="w-3 h-3 text-emerald-400" /> : <Plus className="w-3 h-3 text-zinc-600" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Chart Card */}
      <Card className="border-zinc-800 bg-carbon-900 shadow-2xl">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xl font-bold text-white">
                {chartMode === "pace"
                  ? "Lap Time Trajectory"
                  : chartMode === "gap"
                  ? "Gap to Leader Progression"
                  : "Best Sector Splits Comparison"}{" "}
                — {selectedGP.circuitName}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                {chartMode === "pace"
                  ? excludeOutliers
                    ? "Zoomed onto clean racing laps (pit-out & safety car outliers hidden for high-resolution comparison)."
                    : "Includes pit-in/out and slow laps showing pit lane delta spikes."
                  : chartMode === "gap"
                  ? "Cumulative race gap to P1 across every completed lap (highlights undercuts & safety cars)."
                  : "Fastest S1, S2, and S3 sector times achieved by each selected driver."}
              </CardDescription>
            </div>

            <div className="flex items-center gap-1 p-1 bg-zinc-950 rounded-lg border border-zinc-800 shrink-0">
              {(
                [
                  { id: "pace", label: "Lap Pace" },
                  { id: "gap", label: "Gap to Leader" },
                  { id: "sectors", label: "Sectors" },
                ] as const
              ).map((mode) => (
                <Button
                  key={mode.id}
                  variant={chartMode === mode.id ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setChartMode(mode.id)}
                  className="h-7 text-xs font-mono"
                >
                  {mode.label}
                </Button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="w-full h-80 flex items-center justify-center text-xs font-mono text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-racing-cyan" />
              Loading lap timing dataset...
            </div>
          ) : chartMode === "pace" ? (
            <div className="w-full h-80 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={paceChartData} margin={{ top: 8, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#22273d" />
                  <XAxis dataKey="lap" stroke="#64748b" fontSize={11} tickFormatter={(val) => `L${val}`} />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    domain={[yMin, yMax]}
                    tickFormatter={(val) => formatLapTimeSec(Number(val))}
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
                    labelFormatter={(lap) => `${selectedGP.name} • Lap ${lap}`}
                    formatter={(val: any, name: any) => [formatLapTimeSec(Number(val)), name]}
                  />
                  {activeDrivers.map((driver, idx) => (
                    <Line
                      key={driver.driverNumber}
                      type="monotone"
                      dataKey={`d_${driver.driverNumber}`}
                      name={`#${driver.driverNumber} ${driver.code}`}
                      stroke={driverColorMap.get(driver.driverNumber) || DISTINCT_PALETTE[idx % DISTINCT_PALETTE.length]}
                      strokeWidth={2.2}
                      dot={paceChartData.length < 25 ? { r: 3 } : false}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : chartMode === "gap" ? (
            gapChartData.length > 0 ? (
              <div className="w-full h-80 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={gapChartData} margin={{ top: 8, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#22273d" />
                    <XAxis dataKey="lap" stroke="#64748b" fontSize={11} tickFormatter={(val) => `L${val}`} />
                    <YAxis stroke="#64748b" fontSize={11} reversed tickFormatter={(val) => `+${val}s`} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b0d14",
                        borderColor: "#27272a",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontFamily: "monospace",
                      }}
                      labelFormatter={(lap) => `Lap ${lap}`}
                      formatter={(val: any, name: any) => [`+${Number(val).toFixed(3)}s`, name]}
                    />
                    {activeDrivers.map((driver, idx) => (
                      <Line
                        key={driver.driverNumber}
                        type="monotone"
                        dataKey={`d_${driver.driverNumber}`}
                        name={`#${driver.driverNumber} ${driver.code}`}
                        stroke={driverColorMap.get(driver.driverNumber) || DISTINCT_PALETTE[idx % DISTINCT_PALETTE.length]}
                        strokeWidth={2.2}
                        dot={false}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="w-full h-80 flex items-center justify-center text-xs font-mono text-zinc-400">
                Gap-to-leader progression will populate once official session laps are available.
              </div>
            )
          ) : (
            <div className="w-full h-80 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sectorBarData} margin={{ top: 8, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#22273d" />
                  <XAxis dataKey="code" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => `${v}s`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b0d14",
                      borderColor: "#27272a",
                      borderRadius: "8px",
                      fontSize: "12px",
                      fontFamily: "monospace",
                    }}
                    formatter={(val: any, name: any) => [`${Number(val).toFixed(3)}s`, name]}
                  />
                  <Bar dataKey="s1" name="Best S1" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="s2" name="Best S2" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="s3" name="Best S3" fill="#e10600" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Selected Driver Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-6 pt-4 border-t border-zinc-800 text-xs font-mono">
            {sectorBarData.slice(0, 4).map((row) => (
              <div key={row.code} className="p-3 rounded-lg bg-zinc-950 border border-zinc-800">
                <span className="text-zinc-500 block text-[10px] uppercase">{row.code} Best / Median</span>
                <span className="text-base font-bold text-white block">
                  {row.bestLap ? formatLapTimeSec(row.bestLap) : "--"}
                </span>
                <span className="text-[10px] text-emerald-400 block">
                  Median: {row.medianLap ? formatLapTimeSec(row.medianLap) : "--"} • Trap: {row.topTrap || selectedGP.topSpeedTrapKmH} km/h
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
