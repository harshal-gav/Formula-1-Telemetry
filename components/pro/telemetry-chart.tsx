"use client";

import { useState, useEffect, useMemo } from "react";
import { useGP } from "@/context/gp-context";
import {
  useProSession,
  useProTelemetryTrace,
  resolvePairColors,
} from "@/hooks/use-pro-telemetry";
import { formatLapTimeSec } from "@/lib/api/openf1-utils";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Activity, Loader2, Gauge } from "lucide-react";

type TelemetryViewMode = "all" | "speed" | "delta" | "inputs" | "gear";

export function TelemetryChart() {
  const { selectedGP } = useGP();
  const [sessionType, setSessionType] = useState<string>("auto");
  const [viewMode, setViewMode] = useState<TelemetryViewMode>("all");
  const [driver1Num, setDriver1Num] = useState<number | undefined>(undefined);
  const [driver2Num, setDriver2Num] = useState<number | undefined>(undefined);
  const [lap1, setLap1] = useState<number | undefined>(undefined);
  const [lap2, setLap2] = useState<number | undefined>(undefined);

  // Reset session/driver selections when user switches Grand Prix
  useEffect(() => {
    setSessionType("auto");
    setDriver1Num(undefined);
    setDriver2Num(undefined);
    setLap1(undefined);
    setLap2(undefined);
  }, [selectedGP.id]);

  const { data: sessionData, isLoading: sessionLoading } = useProSession(
    selectedGP.id,
    selectedGP.round,
    sessionType
  );

  const drivers = sessionData?.drivers || [];

  // Default to P1 vs P2 (or fastest two drivers) of the resolved session
  useEffect(() => {
    if (drivers.length >= 2) {
      if (!driver1Num || !drivers.some((d) => d.driverNumber === driver1Num)) {
        setDriver1Num(drivers[0].driverNumber);
      }
      if (!driver2Num || !drivers.some((d) => d.driverNumber === driver2Num)) {
        const second = drivers.find((d) => d.driverNumber !== drivers[0].driverNumber) || drivers[1];
        setDriver2Num(second.driverNumber);
      }
    }
  }, [drivers, driver1Num, driver2Num]);

  const resolvedD1 = driver1Num ?? drivers[0]?.driverNumber;
  const resolvedD2 = driver2Num ?? drivers[1]?.driverNumber;

  const {
    data: traceData,
    isLoading: traceLoading,
    isFetching: traceFetching,
  } = useProTelemetryTrace({
    gpId: selectedGP.id,
    sessionType,
    sessionKey: sessionData?.session?.sessionKey,
    driver1: resolvedD1,
    driver2: resolvedD2,
    lap1,
    lap2,
    isLive: Boolean(sessionData?.session?.isLive),
    enabled: Boolean(sessionData),
  });

  const driver1Laps = useMemo(() => {
    if (!sessionData || !resolvedD1) return [];
    return sessionData.laps
      .filter((l) => l.driverNumber === resolvedD1 && l.lapDuration && l.lapDuration > 0)
      .sort((a, b) => a.lapNumber - b.lapNumber);
  }, [sessionData, resolvedD1]);

  const driver2Laps = useMemo(() => {
    if (!sessionData || !resolvedD2) return [];
    return sessionData.laps
      .filter((l) => l.driverNumber === resolvedD2 && l.lapDuration && l.lapDuration > 0)
      .sort((a, b) => a.lapNumber - b.lapNumber);
  }, [sessionData, resolvedD2]);

  const points = traceData?.points || [];
  const d1Meta = traceData?.driver1;
  const d2Meta = traceData?.driver2;

  const [color1, color2] = resolvePairColors(
    d1Meta?.teamColor || "#27F4D2",
    d2Meta?.teamColor || "#FF8000"
  );

  const isRealOpenF1 = traceData?.mode === "openf1";
  const isUpcomingRace = selectedGP.status === "upcoming";
  const startedSessions = (sessionData?.availableSessions || []).filter((s) => s.started);

  const lapDeltaText = useMemo(() => {
    if (!d1Meta?.lapDuration || !d2Meta?.lapDuration) return "--";
    const diff = d1Meta.lapDuration - d2Meta.lapDuration;
    return `${diff >= 0 ? "+" : ""}${diff.toFixed(3)}s`;
  }, [d1Meta?.lapDuration, d2Meta?.lapDuration]);

  const speedGapText = useMemo(() => {
    if (!d1Meta || !d2Meta) return "--";
    const diff = d1Meta.topSpeed - d2Meta.topSpeed;
    return `${diff >= 0 ? "+" : ""}${diff} km/h`;
  }, [d1Meta, d2Meta]);

  return (
    <Card className="border-zinc-800 bg-carbon-900/90 shadow-2xl">
      <CardHeader className="pb-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <Activity className="w-5 h-5 text-racing-red" />
                {isRealOpenF1
                  ? `${traceData?.sessionName || "Official"} ECU Telemetry Trace`
                  : "Pre-Event Telemetry Benchmark"}
              </CardTitle>
              <Badge
                variant={isRealOpenF1 ? "secondary" : "racing"}
                className={`text-[10px] font-mono uppercase ${
                  isRealOpenF1 ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : ""
                }`}
              >
                {isRealOpenF1 ? "LIVE / OFFICIAL OPENF1 DATA" : "PROJECTED SIMULATION"}
              </Badge>
            </div>
            <CardDescription className="text-xs text-zinc-400 mt-1">
              {isRealOpenF1
                ? `Real car sensor channels (speed, time delta, throttle, brake, gear) normalized over ${selectedGP.lapDistanceMeters.toLocaleString()}m at ${selectedGP.circuitName}.`
                : `Pre-race engineering telemetry baseline for ${selectedGP.circuitName} (${selectedGP.turns} turns, ${selectedGP.topSpeedTrapKmH} km/h speed trap).`}
            </CardDescription>
          </div>

          {/* Channel View Switcher */}
          <div className="flex items-center gap-1 p-1 bg-zinc-950/90 rounded-lg border border-zinc-800 overflow-x-auto max-w-full">
            {(
              [
                { id: "all", label: "All Channels" },
                { id: "speed", label: "Speed + Delta" },
                { id: "inputs", label: "Throttle & Brake" },
                { id: "gear", label: "Gear & RPM" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                variant={viewMode === tab.id ? "default" : "ghost"}
                size="sm"
                onClick={() => setViewMode(tab.id)}
                className="h-7 text-xs font-mono shrink-0"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Session Selector Pills (when weekend sessions exist) */}
        {startedSessions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-zinc-500 uppercase text-[10px]">Session:</span>
            <button
              onClick={() => {
                setSessionType("auto");
                setLap1(undefined);
                setLap2(undefined);
              }}
              className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                sessionType === "auto"
                  ? "bg-zinc-800 text-white border-zinc-600 font-bold"
                  : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
              }`}
            >
              Best Available ({sessionData?.session?.sessionName || "Auto"})
            </button>
            {startedSessions.map((s) => (
              <button
                key={s.sessionKey}
                onClick={() => {
                  setSessionType(s.sessionName);
                  setLap1(undefined);
                  setLap2(undefined);
                }}
                className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                  sessionType.toLowerCase() === s.sessionName.toLowerCase()
                    ? "bg-racing-red/20 text-white border-racing-red font-bold"
                    : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
                }`}
              >
                {s.sessionName}
              </button>
            ))}
          </div>
        )}

        {isUpcomingRace && isRealOpenF1 && (
          <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs font-mono flex items-start gap-2.5">
            <span className="font-bold text-cyan-400 shrink-0">WEEKEND DATA ACTIVE:</span>
            <p className="leading-relaxed">
              The Grand Prix race has not started yet, so Telemetry Trace is displaying official{" "}
              <strong>{traceData?.sessionName}</strong> car ECU telemetry from {selectedGP.circuitName}.
            </p>
          </div>
        )}

        {/* Driver & Lap Selectors */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-zinc-800/60">
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            {/* Driver 1 */}
            <div className="flex flex-wrap items-center gap-2 bg-zinc-950/70 p-2 rounded-lg border border-zinc-800/80">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color1 }} />
              <select
                aria-label="Select Driver 1"
                value={resolvedD1 ?? ""}
                onChange={(e) => {
                  setDriver1Num(Number(e.target.value));
                  setLap1(undefined);
                }}
                className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-white font-bold text-xs cursor-pointer max-w-[180px]"
              >
                {drivers.map((d) => (
                  <option key={d.driverNumber} value={d.driverNumber}>
                    #{d.driverNumber} {d.code} — {d.fullName}
                  </option>
                ))}
              </select>

              {driver1Laps.length > 0 && (
                <select
                  aria-label="Select Driver 1 Lap"
                  value={lap1 ?? ""}
                  onChange={(e) => setLap1(e.target.value ? Number(e.target.value) : undefined)}
                  className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-[11px] cursor-pointer"
                >
                  <option value="">
                    Fastest (L{d1Meta?.lapNumber || "-"} • {formatLapTimeSec(d1Meta?.lapDuration)})
                  </option>
                  {driver1Laps.map((l) => (
                    <option key={l.lapNumber} value={l.lapNumber}>
                      Lap {l.lapNumber} ({formatLapTimeSec(l.lapDuration)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <span className="text-zinc-500 font-bold">VS</span>

            {/* Driver 2 */}
            <div className="flex flex-wrap items-center gap-2 bg-zinc-950/70 p-2 rounded-lg border border-zinc-800/80">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color2 }} />
              <select
                aria-label="Select Driver 2"
                value={resolvedD2 ?? ""}
                onChange={(e) => {
                  setDriver2Num(Number(e.target.value));
                  setLap2(undefined);
                }}
                className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-white font-bold text-xs cursor-pointer max-w-[180px]"
              >
                {drivers.map((d) => (
                  <option key={d.driverNumber} value={d.driverNumber}>
                    #{d.driverNumber} {d.code} — {d.fullName}
                  </option>
                ))}
              </select>

              {driver2Laps.length > 0 && (
                <select
                  aria-label="Select Driver 2 Lap"
                  value={lap2 ?? ""}
                  onChange={(e) => setLap2(e.target.value ? Number(e.target.value) : undefined)}
                  className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-zinc-300 text-[11px] cursor-pointer"
                >
                  <option value="">
                    Fastest (L{d2Meta?.lapNumber || "-"} • {formatLapTimeSec(d2Meta?.lapDuration)})
                  </option>
                  {driver2Laps.map((l) => (
                    <option key={l.lapNumber} value={l.lapNumber}>
                      Lap {l.lapNumber} ({formatLapTimeSec(l.lapDuration)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {(sessionLoading || traceLoading || traceFetching) && (
            <span className="text-xs font-mono text-amber-400 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading ECU telemetry...
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {points.length === 0 ? (
          <div className="w-full h-80 flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/60 text-xs font-mono text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-racing-red" />
            Synchronizing OpenF1 telemetry channels...
          </div>
        ) : (
          <div className="space-y-5">
            {/* 1. SPEED TRACE */}
            {(viewMode === "all" || viewMode === "speed") && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono px-1">
                  <span className="text-zinc-300 font-bold flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-racing-red" />
                    Speed Trace (km/h)
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1" style={{ color: color1 }}>
                      <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: color1 }} />
                      {d1Meta?.code} ({formatLapTimeSec(d1Meta?.lapDuration)})
                    </span>
                    <span className="flex items-center gap-1" style={{ color: color2 }}>
                      <span className="w-2.5 h-0.5 inline-block border-b border-dashed" style={{ borderColor: color2 }} />
                      {d2Meta?.code} ({formatLapTimeSec(d2Meta?.lapDuration)})
                    </span>
                  </div>
                </div>
                <div className={viewMode === "speed" ? "w-full h-72" : "w-full h-60"}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={points} syncId="telemetry-sync" margin={{ top: 5, right: 16, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                      <XAxis dataKey="distance" stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}m`} />
                      <YAxis stroke="#64748b" fontSize={10} domain={[40, "dataMax + 15"]} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b0d14",
                          borderColor: "#27272a",
                          borderRadius: "8px",
                          fontSize: "11px",
                          fontFamily: "monospace",
                        }}
                        labelFormatter={(label) => `${selectedGP.circuitName} @ ${label}m`}
                      />
                      <Line
                        type="monotone"
                        dataKey="speed1"
                        name={`${d1Meta?.code || "D1"} Speed (km/h)`}
                        stroke={color1}
                        strokeWidth={2.2}
                        dot={false}
                        activeDot={{ r: 3.5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="speed2"
                        name={`${d2Meta?.code || "D2"} Speed (km/h)`}
                        stroke={color2}
                        strokeWidth={2.2}
                        strokeDasharray="4 3"
                        dot={false}
                        activeDot={{ r: 3.5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 2. TIME DELTA TRACE */}
            {(viewMode === "all" || viewMode === "speed" || viewMode === "delta") && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono px-1">
                  <span className="text-zinc-300 font-bold">
                    Cumulative Time Delta: {d1Meta?.code} vs {d2Meta?.code} (sec)
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Below 0 = <span style={{ color: color1 }}>{d1Meta?.code}</span> ahead • Above 0 ={" "}
                    <span style={{ color: color2 }}>{d2Meta?.code}</span> ahead
                  </span>
                </div>
                <div className={viewMode === "delta" ? "w-full h-64" : "w-full h-36"}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={points} syncId="telemetry-sync" margin={{ top: 5, right: 16, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                      <XAxis dataKey="distance" stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}m`} />
                      <YAxis stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v > 0 ? "+" : ""}${Number(v).toFixed(2)}s`} />
                      <ReferenceLine y={0} stroke="#52525b" strokeDasharray="2 2" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b0d14",
                          borderColor: "#27272a",
                          borderRadius: "8px",
                          fontSize: "11px",
                          fontFamily: "monospace",
                        }}
                        labelFormatter={(label) => `${label}m`}
                        formatter={(val: any) => [`${Number(val) >= 0 ? "+" : ""}${Number(val).toFixed(3)}s`, "Time Delta"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="deltaSeconds"
                        stroke="#22d3ee"
                        fill="#22d3ee"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 3. THROTTLE & BRAKE TRACE */}
            {(viewMode === "all" || viewMode === "inputs") && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono px-1">
                  <span className="text-zinc-300 font-bold">Throttle (%) &amp; Brake Application (%)</span>
                  <span className="text-[11px] text-zinc-400">
                    Solid = Throttle • Red = {d1Meta?.code} Brake
                  </span>
                </div>
                <div className={viewMode === "inputs" ? "w-full h-64" : "w-full h-40"}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={points} syncId="telemetry-sync" margin={{ top: 5, right: 16, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                      <XAxis dataKey="distance" stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}m`} />
                      <YAxis stroke="#64748b" fontSize={10} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b0d14",
                          borderColor: "#27272a",
                          borderRadius: "8px",
                          fontSize: "11px",
                          fontFamily: "monospace",
                        }}
                        labelFormatter={(label) => `${label}m`}
                      />
                      <Line
                        type="monotone"
                        dataKey="throttle1"
                        name={`${d1Meta?.code} Throttle %`}
                        stroke={color1}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="throttle2"
                        name={`${d2Meta?.code} Throttle %`}
                        stroke={color2}
                        strokeWidth={2}
                        strokeDasharray="4 3"
                        dot={false}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="brake1"
                        name={`${d1Meta?.code} Brake %`}
                        stroke="#ef4444"
                        strokeWidth={1.6}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 4. GEAR & RPM TRACE */}
            {(viewMode === "all" || viewMode === "gear") && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono px-1">
                  <span className="text-zinc-300 font-bold">Gear Selection (1-8)</span>
                  <span className="text-[11px] text-zinc-400">
                    {d1Meta?.code} vs {d2Meta?.code} shift points
                  </span>
                </div>
                <div className={viewMode === "gear" ? "w-full h-64" : "w-full h-36"}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={points} syncId="telemetry-sync" margin={{ top: 5, right: 16, left: -10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                      <XAxis dataKey="distance" stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}m`} />
                      <YAxis stroke="#64748b" fontSize={10} domain={[1, 8]} ticks={[1, 2, 3, 4, 5, 6, 7, 8]} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b0d14",
                          borderColor: "#27272a",
                          borderRadius: "8px",
                          fontSize: "11px",
                          fontFamily: "monospace",
                        }}
                        labelFormatter={(label) => `${label}m`}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="gear1"
                        name={`${d1Meta?.code} Gear`}
                        stroke={color1}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="gear2"
                        name={`${d2Meta?.code} Gear`}
                        stroke={color2}
                        strokeWidth={2}
                        strokeDasharray="4 3"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Key Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-zinc-800/80 text-xs font-mono">
          <div className="p-2.5 rounded bg-carbon-950/60 border border-zinc-800">
            <span className="text-zinc-500 block text-[10px] uppercase">Lap Time Delta</span>
            <span className="text-base font-bold text-racing-cyan">{lapDeltaText}</span>
            <span className="text-[10px] text-zinc-400 block truncate">
              {d1Meta?.code} {formatLapTimeSec(d1Meta?.lapDuration)} vs {d2Meta?.code} {formatLapTimeSec(d2Meta?.lapDuration)}
            </span>
          </div>
          <div className="p-2.5 rounded bg-carbon-950/60 border border-zinc-800">
            <span className="text-zinc-500 block text-[10px] uppercase">Peak Speed Trap</span>
            <span className="text-base font-bold text-white">
              {Math.max(d1Meta?.topSpeed || 0, d2Meta?.topSpeed || 0)} km/h
            </span>
            <span className="text-[10px] text-emerald-400 block truncate">
              {d1Meta?.code} {d1Meta?.topSpeed} vs {d2Meta?.code} {d2Meta?.topSpeed} ({speedGapText})
            </span>
          </div>
          <div className="p-2.5 rounded bg-carbon-950/60 border border-zinc-800">
            <span className="text-zinc-500 block text-[10px] uppercase">Full Throttle %</span>
            <span className="text-base font-bold text-white">
              {d1Meta?.fullThrottlePct ?? 0}% vs {d2Meta?.fullThrottlePct ?? 0}%
            </span>
            <span className="text-[10px] text-zinc-400 block">
              Braking: {d1Meta?.brakingPct ?? 0}% vs {d2Meta?.brakingPct ?? 0}%
            </span>
          </div>
          <div className="p-2.5 rounded bg-carbon-950/60 border border-zinc-800">
            <span className="text-zinc-500 block text-[10px] uppercase">Sector Splits (S1 / S2 / S3)</span>
            <span className="text-xs font-bold text-white block truncate">
              {d1Meta?.code}: {d1Meta?.s1?.toFixed(2) ?? "--"} / {d1Meta?.s2?.toFixed(2) ?? "--"} / {d1Meta?.s3?.toFixed(2) ?? "--"}
            </span>
            <span className="text-[10px] text-zinc-400 block truncate">
              {d2Meta?.code}: {d2Meta?.s1?.toFixed(2) ?? "--"} / {d2Meta?.s2?.toFixed(2) ?? "--"} / {d2Meta?.s3?.toFixed(2) ?? "--"}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
