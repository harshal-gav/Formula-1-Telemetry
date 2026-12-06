"use client";

import { useState, useEffect, useMemo } from "react";
import { useGP } from "@/context/gp-context";
import { useProSession } from "@/hooks/use-pro-telemetry";
import { PRO_DRIVERS } from "@/lib/drivers";
import { ReplayFrame, ReplayFrameRow } from "@/lib/api/telemetry-types";
import { formatLapTimeSec } from "@/lib/api/openf1-utils";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import {
  Play,
  Pause,
  RotateCcw,
  CloudRain,
  Thermometer,
  Wind,
  Flag,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Loader2,
} from "lucide-react";

const POSITION_COLORS = ["#27F4D2", "#4781D7", "#F47600", "#ED1131", "#FACC15", "#A855F7"];

function buildProjectedReplayFrames(totalLaps: number, baseLapTime: number, round: number): ReplayFrame[] {
  const frames: ReplayFrame[] = [];
  const drivers = PRO_DRIVERS.slice(0, 20);

  for (let lap = 1; lap <= totalLaps; lap++) {
    const snapshots = drivers.map((d, idx) => {
      const pitLap = Math.max(10, Math.round(totalLaps * (0.34 + (idx % 4) * 0.05)));
      const pitted = lap >= pitLap;
      const stintAge = pitted ? lap - pitLap + 1 : lap;
      const compound = idx % 3 === 0 ? (pitted ? "HARD" : "MEDIUM") : (pitted ? "MEDIUM" : "SOFT");
      const pace = baseLapTime + d.speedOffset * -0.14 + stintAge * 0.045;
      const cumTime = lap * (baseLapTime + d.speedOffset * -0.12) + (pitted ? 21.5 : 0) + Math.sin(lap * 0.4 + idx) * 0.8;
      return { d, pace, cumTime, compound, stintAge, pitStops: pitted ? 1 : 0 };
    });

    snapshots.sort((a, b) => a.cumTime - b.cumTime);
    const leaderCum = snapshots[0].cumTime;

    const rows: ReplayFrameRow[] = snapshots.map((s, idx) => {
      const gap = idx === 0 ? 0 : Math.max(0.1, s.cumTime - leaderCum);
      const prevGap = idx > 0 ? Math.max(0.1, s.cumTime - snapshots[idx - 1].cumTime) : 0;
      const best = baseLapTime + s.d.speedOffset * -0.16;

      return {
        position: idx + 1,
        driverNumber: s.d.number,
        code: s.d.code,
        fullName: s.d.name,
        teamName: s.d.constructorName,
        teamColor: s.d.teamColor,
        gapToLeader: idx === 0 ? "LEADER" : `+${gap.toFixed(3)}s`,
        interval: idx === 0 ? "-" : `+${prevGap.toFixed(3)}s`,
        gapSeconds: Number(gap.toFixed(3)),
        lastLapTime: formatLapTimeSec(s.pace),
        lastLapSeconds: Number(s.pace.toFixed(3)),
        bestLapTime: formatLapTimeSec(best),
        bestLapSeconds: Number(best.toFixed(3)),
        isFastestLap: idx === 0 || (round % 3 === idx),
        tyreCompound: s.compound,
        tyreAge: s.stintAge,
        pitStops: s.pitStops,
        status: "RACING",
      };
    });

    frames.push({ lap, rows });
  }

  return frames;
}

export function ReplayTower({ totalLaps: propTotalLaps }: { totalLaps?: number }) {
  const { selectedGP } = useGP();
  const [sessionType, setSessionType] = useState<string>("auto");
  const [currentLap, setCurrentLap] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(1);
  const [driverFilter, setDriverFilter] = useState<string>("");

  useEffect(() => {
    setSessionType("auto");
    setIsPlaying(false);
  }, [selectedGP.id]);

  const { data: sessionData, isLoading } = useProSession(
    selectedGP.id,
    selectedGP.round,
    sessionType
  );

  const hasRealFrames = (sessionData?.replayFrames?.length || 0) > 0;
  const startedSessions = (sessionData?.availableSessions || []).filter((s) => s.started);

  const replayFrames = useMemo(() => {
    if (hasRealFrames && sessionData) {
      return sessionData.replayFrames;
    }
    return buildProjectedReplayFrames(
      propTotalLaps || selectedGP.totalLaps,
      selectedGP.baseLapTimeSeconds,
      selectedGP.round
    );
  }, [hasRealFrames, sessionData, propTotalLaps, selectedGP.totalLaps, selectedGP.baseLapTimeSeconds, selectedGP.round]);

  const totalLaps = replayFrames.length || propTotalLaps || selectedGP.totalLaps;

  // Initialize / clamp currentLap when GP or session switches
  useEffect(() => {
    if (totalLaps > 0) {
      setCurrentLap(totalLaps);
      setIsPlaying(false);
    }
  }, [selectedGP.id, sessionType, totalLaps]);

  // Playback loop advances currentLap cleanly — UI derives directly from replayFrames[currentLap - 1]
  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      setCurrentLap((prev) => {
        if (prev >= totalLaps) {
          setIsPlaying(false);
          return totalLaps;
        }
        return prev + 1;
      });
    }, 1200 / playbackSpeed);

    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed, totalLaps]);

  const activeFrame =
    replayFrames.find((f) => f.lap === currentLap) ||
    replayFrames[replayFrames.length - 1];

  const displayedRows = useMemo(() => {
    const rows = activeFrame?.rows || [];
    if (!driverFilter) return rows;
    const term = driverFilter.toLowerCase();
    return rows.filter(
      (r) =>
        r.fullName.toLowerCase().includes(term) ||
        r.code.toLowerCase().includes(term) ||
        r.teamName.toLowerCase().includes(term) ||
        String(r.driverNumber) === term
    );
  }, [activeFrame, driverFilter]);

  // Position History Chart for top 6 finishers across all laps
  const topContenders = useMemo(() => {
    const finalFrame = replayFrames[replayFrames.length - 1];
    return (finalFrame?.rows || []).slice(0, 6);
  }, [replayFrames]);

  const positionChartData = useMemo(() => {
    const topNums = new Set(topContenders.map((r) => r.driverNumber));
    return replayFrames.map((frame) => {
      const point: Record<string, number> = { lap: frame.lap };
      for (const row of frame.rows) {
        if (topNums.has(row.driverNumber)) {
          point[`d_${row.driverNumber}`] = row.position;
        }
      }
      return point;
    });
  }, [replayFrames, topContenders]);

  const weather = sessionData?.weather || {
    trackTemp: selectedGP.weather.trackTemp,
    airTemp: selectedGP.weather.airTemp,
    humidity: 45,
    rainfall: selectedGP.weather.rainProbability > 40 ? 1 : 0,
    windSpeed: 2.5,
    condition: selectedGP.weather.condition,
    source: "circuit" as const,
  };

  const togglePlay = () => {
    if (!isPlaying && currentLap >= totalLaps) {
      setCurrentLap(1);
    }
    setIsPlaying(!isPlaying);
  };

  return (
    <div className="space-y-6">
      {/* Position Chart Synchronized with Replay Lap Cursor */}
      <Card className="border-zinc-800 bg-carbon-900/95 shadow-xl">
        <CardHeader className="pb-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold text-white">
                Lap-by-Lap Position Changes (Top 6) — Cursor @ Lap {currentLap}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Scrubbing the replay slider or clicking Play updates both this track-position graph and the timing tower below.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
              {topContenders.map((d, idx) => (
                <span key={d.driverNumber} className="flex items-center gap-1" style={{ color: POSITION_COLORS[idx % POSITION_COLORS.length] }}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: POSITION_COLORS[idx % POSITION_COLORS.length] }} />
                  {d.code}
                </span>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={positionChartData} margin={{ top: 8, right: 16, left: -16, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                <XAxis dataKey="lap" stroke="#64748b" fontSize={10} tickFormatter={(v) => `L${v}`} />
                <YAxis
                  stroke="#64748b"
                  fontSize={10}
                  reversed
                  domain={[1, 20]}
                  ticks={[1, 3, 5, 10, 15, 20]}
                  tickFormatter={(v) => `P${v}`}
                />
                <ReferenceLine x={currentLap} stroke="#e10600" strokeWidth={2} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0b0d14",
                    borderColor: "#27272a",
                    borderRadius: "8px",
                    fontSize: "11px",
                    fontFamily: "monospace",
                  }}
                  labelFormatter={(lap) => `Lap ${lap}`}
                  formatter={(val: any, name: any) => [`P${val}`, name]}
                />
                {topContenders.map((d, idx) => (
                  <Line
                    key={d.driverNumber}
                    type="stepAfter"
                    dataKey={`d_${d.driverNumber}`}
                    name={d.code}
                    stroke={POSITION_COLORS[idx % POSITION_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Timing Tower */}
      <Card className="border-zinc-800 bg-carbon-900/95 shadow-2xl">
        <CardHeader className="border-b border-zinc-800/80 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-red-500 font-mono text-xs font-bold">
                  <Radio className="w-4 h-4" />
                  <span>{hasRealFrames ? `${sessionData?.session?.sessionName?.toUpperCase()} REPLAY` : "PRE-RACE SIMULATION"}</span>
                </div>
                <Badge
                  variant={hasRealFrames ? "secondary" : "racing"}
                  className={`text-[10px] font-mono uppercase ${
                    hasRealFrames ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : ""
                  }`}
                >
                  {hasRealFrames ? "OPENF1 TELEMETRY ARCHIVE" : "PROJECTED SIMULATION"}
                </Badge>
                <Badge variant="outline" className="text-[10px] font-mono text-zinc-400">
                  {displayedRows.length} CARS
                </Badge>
              </div>
              <CardTitle className="text-xl font-black tracking-tight text-white mt-1">
                Timing &amp; Telemetry Replay Tower — {selectedGP.name}
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                {selectedGP.circuitName} ({selectedGP.country}) • Lap {currentLap} of {totalLaps}
              </CardDescription>
            </div>

            {/* Weather Conditions */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs font-mono bg-zinc-950/80 px-3 py-2 rounded-lg border border-zinc-800 shrink-0">
              <span className="flex items-center gap-1 text-zinc-300 shrink-0">
                <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                Track: {weather.trackTemp}°C
              </span>
              <span className="flex items-center gap-1 text-zinc-300 shrink-0">
                <Wind className="w-3.5 h-3.5 text-cyan-400" />
                Air: {weather.airTemp}°C
              </span>
              <span className="flex items-center gap-1 text-zinc-300 shrink-0">
                <CloudRain className="w-3.5 h-3.5 text-blue-400" />
                {weather.source === "openf1" ? `Hum: ${weather.humidity}%` : `Rain: ${selectedGP.weather.rainProbability}%`}
              </span>
              <span className="flex items-center gap-1 text-emerald-400 font-bold shrink-0">
                <Flag className="w-3.5 h-3.5" />
                {weather.condition}
              </span>
            </div>
          </div>

          {/* Playback Control Bar & Session Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 mt-2 border-t border-zinc-800/60">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={isPlaying ? "destructive" : "racing"}
                size="sm"
                onClick={togglePlay}
                className="h-8 gap-1.5 font-mono text-xs font-bold"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? "PAUSE" : "PLAY REPLAY"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentLap((p) => Math.max(1, p - 1));
                }}
                className="h-8 w-8 p-0 text-zinc-300"
                title="Previous Lap"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentLap((p) => Math.min(totalLaps, p + 1));
                }}
                className="h-8 w-8 p-0 text-zinc-300"
                title="Next Lap"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentLap(1);
                }}
                className="h-8 w-8 p-0 text-zinc-400"
                title="Reset to Lap 1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>

              <div className="flex items-center bg-zinc-950 rounded border border-zinc-800 p-0.5">
                {([1, 2, 4] as const).map((speed) => (
                  <button
                    key={speed}
                    onClick={() => setPlaybackSpeed(speed)}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded cursor-pointer ${
                      playbackSpeed === speed
                        ? "bg-zinc-800 text-white font-bold"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {speed}x
                  </button>
                ))}
              </div>

              {startedSessions.length > 0 && (
                <select
                  aria-label="Replay session"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-white cursor-pointer"
                >
                  <option value="auto">Auto ({sessionData?.session?.sessionName || "Best"})</option>
                  {startedSessions.map((s) => (
                    <option key={s.sessionKey} value={s.sessionName}>
                      {s.sessionName}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Find driver / team..."
                  value={driverFilter}
                  onChange={(e) => setDriverFilter(e.target.value)}
                  className="pl-8 pr-3 py-1 bg-zinc-950 border border-zinc-800 rounded text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-racing-red w-36 sm:w-44"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <span className="font-mono text-xs font-bold text-white shrink-0">
                LAP {currentLap} / {totalLaps}
              </span>
              <input
                type="range"
                min={1}
                max={Math.max(1, totalLaps)}
                value={currentLap}
                onChange={(e) => {
                  setIsPlaying(false);
                  setCurrentLap(Number(e.target.value));
                }}
                className="w-full sm:w-48 accent-racing-red cursor-pointer"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-20 flex items-center justify-center text-xs font-mono text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-purple-400" />
              Reconstructing lap-by-lap race timing frames...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-zinc-950/90 text-zinc-400 text-[11px] uppercase tracking-wider border-b border-zinc-800">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center">Pos</th>
                    <th className="py-2.5 px-3">Driver</th>
                    <th className="py-2.5 px-3">Team</th>
                    <th className="py-2.5 px-3 text-right">Gap</th>
                    <th className="py-2.5 px-3 text-right">Interval</th>
                    <th className="py-2.5 px-3 text-right">Last Lap</th>
                    <th className="py-2.5 px-3 text-right">Best Lap</th>
                    <th className="py-2.5 px-3 text-center">Tyre</th>
                    <th className="py-2.5 px-3 text-center">Stops</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/50">
                  {displayedRows.map((row) => (
                    <tr
                      key={row.driverNumber}
                      className={`hover:bg-zinc-800/40 transition-colors ${
                        row.status === "RETIRED" ? "opacity-55" : ""
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center font-bold text-white">
                        <span
                          className={`inline-block w-6 text-center ${
                            row.position === 1
                              ? "text-amber-400 font-extrabold"
                              : row.position <= 3
                              ? "text-zinc-200"
                              : "text-zinc-400"
                          }`}
                        >
                          {row.position}
                        </span>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-1 h-4 rounded-full"
                            style={{ backgroundColor: row.teamColor }}
                          />
                          <span className="font-bold text-white tracking-wide">
                            {row.code}
                          </span>
                          <span className="text-zinc-400 hidden sm:inline text-[11px]">
                            #{row.driverNumber} {row.fullName}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-zinc-400 text-[11px]">{row.teamName}</td>

                      <td className="py-2.5 px-3 text-right text-zinc-200 font-bold">
                        {row.gapToLeader}
                      </td>

                      <td className="py-2.5 px-3 text-right text-zinc-400">{row.interval}</td>

                      <td className="py-2.5 px-3 text-right text-zinc-300">{row.lastLapTime}</td>

                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={
                            row.isFastestLap
                              ? "text-purple-400 font-bold underline decoration-purple-500/60"
                              : "text-zinc-400"
                          }
                        >
                          {row.bestLapTime}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            row.tyreCompound === "SOFT"
                              ? "bg-red-600/20 text-red-400 border border-red-500/30"
                              : row.tyreCompound === "MEDIUM"
                              ? "bg-amber-400/20 text-amber-300 border border-amber-400/30"
                              : row.tyreCompound === "INTERMEDIATE"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : "bg-zinc-200/20 text-zinc-200 border border-zinc-200/30"
                          }`}
                        >
                          {row.tyreCompound[0]} ({row.tyreAge}L)
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-center text-zinc-400">{row.pitStops}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
