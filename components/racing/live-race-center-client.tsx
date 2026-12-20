"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, CheckCircle2, Flag, Trophy, Zap } from "lucide-react";
import { GrandPrixCircuit, GrandPrixWeekendInfo } from "@/lib/grand-prix";
import { QualifyingResult, RaceResult } from "@/lib/api/types";
import { RoundSessionDisplay } from "@/lib/api/f1-live-server";
import { WeekendLiveFeedSummary } from "@/lib/api/f1-signalr-live";

interface LiveRaceCenterClientProps {
  round: number;
  initialGp: GrandPrixCircuit;
  initialWeekendInfo: GrandPrixWeekendInfo;
  initialSessions: RoundSessionDisplay[];
  initialRaceResults: RaceResult[];
  initialQualifyingResults: QualifyingResult[];
  initialEffectiveResult?: GrandPrixCircuit["result"];
  initialLiveSummary: WeekendLiveFeedSummary | null;
}

export function LiveRaceCenterClient({
  round,
  initialGp,
  initialWeekendInfo,
  initialSessions,
  initialRaceResults,
  initialQualifyingResults,
  initialEffectiveResult,
  initialLiveSummary,
}: LiveRaceCenterClientProps) {
  const [gp, setGp] = useState(initialGp);
  const [weekendInfo, setWeekendInfo] = useState(initialWeekendInfo);
  const [sessions, setSessions] = useState(initialSessions);
  const [raceResults, setRaceResults] = useState(initialRaceResults);
  const [qualifyingResults, setQualifyingResults] = useState(initialQualifyingResults);
  const [effectiveResult, setEffectiveResult] = useState(initialEffectiveResult);
  const [liveSummary, setLiveSummary] = useState(initialLiveSummary);

  useEffect(() => {
    let active = true;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let currentIntervalMs = 60000;

    const schedulePoll = (intervalMs: number) => {
      if (pollTimer && currentIntervalMs === intervalMs) return;
      if (pollTimer) clearInterval(pollTimer);
      currentIntervalMs = intervalMs;
      pollTimer = setInterval(() => void syncRound(), intervalMs);
    };

    const syncRound = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/f1/weekend?round=${round}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        const details = data?.focusDetails;
        if (details) {
          if (details.gp) setGp(details.gp);
          if (details.weekendInfo) setWeekendInfo(details.weekendInfo);
          if (Array.isArray(details.sessions)) setSessions(details.sessions);
          if (Array.isArray(details.raceResults)) setRaceResults(details.raceResults);
          if (Array.isArray(details.qualifyingResults)) setQualifyingResults(details.qualifyingResults);
          if (details.effectiveResult) setEffectiveResult(details.effectiveResult);
        }
        if (data?.liveRaceSummary !== undefined) {
          setLiveSummary(data.liveRaceSummary);
        }

        const liveActive =
          details?.weekendInfo?.status === "live" || Boolean(data?.liveRaceSummary?.isLive);
        schedulePoll(liveActive ? 15000 : 60000);
      } catch {
        // Keep initial SSR data on transient error
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void syncRound();
    };

    void syncRound();
    schedulePoll(initialWeekendInfo?.status === "live" ? 15000 : 60000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [round, initialWeekendInfo?.status]);

  const isLive = weekendInfo.status === "live";

  return (
    <>
      {/* Live Session / Weekend Alert Banner */}
      {isLive && (
        <section aria-label="Live Session Progress" className="p-6 rounded-2xl bg-carbon-900 border border-red-500/40 shadow-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-bold text-base">
              <span className="w-2.5 h-2.5 rounded-full bg-racing-red animate-ping" />
              <span>
                {weekendInfo.stage === "race_live" || weekendInfo.stage === "session_live"
                  ? `${weekendInfo.activeSession?.name || "Grand Prix"} Live Now`
                  : `${gp.name} Race Weekend Underway`}
              </span>
            </div>
            <Badge variant="racing" className="text-[10px] animate-pulse">{weekendInfo.label}</Badge>
          </div>
          <p className="text-xs font-mono text-zinc-300">
            {weekendInfo.detail}. Real-time session schedules and Qualifying/Race classifications at {gp.circuitName} update automatically as FIA timing publishes telemetry.
          </p>
          {liveSummary?.isLive && liveSummary.topDrivers.length > 0 && (
            <div className="pt-2 space-y-2 border-t border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-red-400 font-bold">
                  LIVE {liveSummary.sessionName.toUpperCase()} • LAP {liveSummary.currentLap}/{liveSummary.totalLaps}
                </span>
                <span className="text-zinc-300">
                  Track Status: <strong className="text-white">{liveSummary.trackStatus}</strong> • Track {liveSummary.weather.trackTemp}°C ({liveSummary.weather.condition})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs font-mono">
                {liveSummary.topDrivers.slice(0, 10).map((drv) => (
                  <div
                    key={drv.code}
                    className="p-2.5 rounded-lg bg-zinc-950/90 border border-zinc-800 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-amber-400 font-bold">P{drv.position}</span>
                      <span
                        className="w-1.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: drv.teamColor }}
                      />
                      <span className="text-white font-bold truncate">{drv.code}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-zinc-200">{drv.gapToLeader}</span>
                      <span className="block text-[10px] text-zinc-500">
                        {drv.tyreCompound} ({drv.tyreAge}L)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80">
                <span className="text-[11px] font-mono text-zinc-400">
                  Want real-time 60fps track map, all 22 cars, 24 mini-sectors, FIA Radio &amp; Telemetry traces?
                </span>
                <Link href="/pro/live-timing">
                  <Button variant="racing" size="sm" className="text-xs font-mono gap-1.5 shadow-md shadow-racing-red/30">
                    <Zap className="w-3.5 h-3.5 fill-white" />
                    <span>Open Live 60fps Tracker &amp; Timing (Pro)</span>
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Weekend Session Schedule Strip */}
      {sessions.length > 0 && (
        <section aria-label="Grand Prix Weekend Schedule" className="p-5 rounded-2xl bg-carbon-900/80 border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white uppercase tracking-wide flex items-center gap-2">
              <Clock className="w-4 h-4 text-racing-red" />
              <span>Weekend Session Timetable (UTC)</span>
            </h2>
            <span className="text-[11px] font-mono text-zinc-500">{sessions.length} SESSIONS</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 font-mono text-xs">
            {sessions.map((s) => (
              <div
                key={`${s.name}-${s.dateStart}`}
                className={`p-3 rounded-xl border ${
                  s.status === "live"
                    ? "border-red-500 bg-red-950/30"
                    : s.status === "completed"
                    ? "border-emerald-500/30 bg-zinc-950/80"
                    : "border-zinc-800 bg-zinc-950/60"
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="font-bold text-white truncate">{s.name}</span>
                  {s.status === "completed" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : s.status === "live" ? (
                    <span className="text-[10px] text-red-400 font-bold animate-pulse">LIVE</span>
                  ) : (
                    <span className="text-[10px] text-zinc-500">NEXT</span>
                  )}
                </div>
                <span className="text-[11px] text-zinc-400 block">
                  {s.dateStart.slice(0, 10)} • {s.dateStart.slice(11, 16)} UTC
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Official Race Result Card if Completed */}
      {effectiveResult && (
        <section aria-label="Official Race Classification" className="p-6 rounded-2xl bg-carbon-900 border border-zinc-800 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-racing-red" />
              <span>Official Race Classification &amp; Podium Finishes</span>
            </h2>
            <Badge variant="secondary" className="text-[10px] font-mono">OFFICIAL TIMING</Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-carbon-950/70 border border-amber-500/30">
              <span className="text-[10px] font-mono text-amber-400 font-bold block uppercase">P1 Winner</span>
              <span className="text-base font-bold text-white block">{effectiveResult.winner}</span>
              <span className="text-xs text-zinc-400 block">{effectiveResult.team} • {effectiveResult.winningTime}</span>
            </div>
            <div className="p-4 rounded-xl bg-carbon-950/70 border border-zinc-700">
              <span className="text-[10px] font-mono text-zinc-400 font-bold block uppercase">P2 Podium</span>
              <span className="text-base font-bold text-white block">{effectiveResult.p2}</span>
              <span className="text-xs text-zinc-500 block">Official Classification</span>
            </div>
            <div className="p-4 rounded-xl bg-carbon-950/70 border border-amber-700/30">
              <span className="text-[10px] font-mono text-amber-600 font-bold block uppercase">P3 Podium</span>
              <span className="text-base font-bold text-white block">{effectiveResult.p3}</span>
              <span className="text-xs text-zinc-500 block">Official Classification</span>
            </div>
          </div>
          {effectiveResult.fastestLap && (
            <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-racing-cyan">
              <span>Fastest Lap Honor: <strong>{effectiveResult.fastestLap}</strong></span>
              <span className="text-zinc-500 text-[11px]">Fastest Race Lap</span>
            </div>
          )}

          {raceResults.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-carbon-950/60 mt-4">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-zinc-950 text-zinc-400 text-[11px] uppercase border-b border-zinc-800">
                  <tr>
                    <th scope="col" className="py-2 px-3">Pos</th>
                    <th scope="col" className="py-2 px-3">Driver</th>
                    <th scope="col" className="py-2 px-3 hidden sm:table-cell">Constructor</th>
                    <th scope="col" className="py-2 px-3 text-center">Grid</th>
                    <th scope="col" className="py-2 px-3 text-center hidden md:table-cell">Laps</th>
                    <th scope="col" className="py-2 px-3">Time / Status</th>
                    <th scope="col" className="py-2 px-3 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                  {raceResults.map((r) => (
                    <tr key={`${r.position}-${r.Driver.driverId}`} className="hover:bg-zinc-800/30">
                      <td className="py-2 px-3 font-bold text-white">P{r.position}</td>
                      <td className="py-2 px-3 font-semibold text-white">
                        {r.Driver.givenName} {r.Driver.familyName}
                      </td>
                      <td className="py-2 px-3 text-zinc-400 hidden sm:table-cell">{r.Constructor.name}</td>
                      <td className="py-2 px-3 text-center text-zinc-400">P{r.grid}</td>
                      <td className="py-2 px-3 text-center text-zinc-400 hidden md:table-cell">{r.laps}</td>
                      <td className="py-2 px-3 text-zinc-300">{r.Time?.time || r.status}</td>
                      <td className="py-2 px-3 text-right font-bold text-amber-400">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Official Qualifying Classification / Starting Grid */}
      {qualifyingResults.length > 0 && (
        <section aria-label="Qualifying Classification" className="p-6 rounded-2xl bg-carbon-900 border border-zinc-800 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Official Qualifying Classification &amp; Starting Grid</span>
            </h2>
            <Badge variant="outline" className="text-[10px] font-mono text-amber-400 border-amber-500/40">
              {qualifyingResults.length} DRIVERS CLASSIFIED
            </Badge>
          </div>
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-carbon-950/60">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-zinc-950 text-zinc-400 text-[11px] uppercase border-b border-zinc-800">
                <tr>
                  <th scope="col" className="py-2 px-3">Pos</th>
                  <th scope="col" className="py-2 px-3">Driver</th>
                  <th scope="col" className="py-2 px-3 hidden sm:table-cell">Constructor</th>
                  <th scope="col" className="py-2 px-3 text-right">Q1</th>
                  <th scope="col" className="py-2 px-3 text-right hidden sm:table-cell">Q2</th>
                  <th scope="col" className="py-2 px-3 text-right">Q3</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                {qualifyingResults.map((q) => (
                  <tr key={`${q.position}-${q.Driver.driverId}`} className="hover:bg-zinc-800/30">
                    <td className={`py-2 px-3 font-bold ${q.position === "1" ? "text-amber-400" : "text-white"}`}>
                      P{q.position}
                    </td>
                    <td className="py-2 px-3 font-semibold text-white">
                      {q.Driver.givenName} {q.Driver.familyName}
                    </td>
                    <td className="py-2 px-3 text-zinc-400 hidden sm:table-cell">{q.Constructor.name}</td>
                    <td className="py-2 px-3 text-right text-zinc-400">{q.Q1 || "-"}</td>
                    <td className="py-2 px-3 text-right text-zinc-400 hidden sm:table-cell">{q.Q2 || "-"}</td>
                    <td className="py-2 px-3 text-right font-bold text-racing-cyan">{q.Q3 || q.Q2 || q.Q1 || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
