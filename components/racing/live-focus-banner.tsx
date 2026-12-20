"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Zap } from "lucide-react";
import { GrandPrixCircuit } from "@/lib/grand-prix";
import { ProDriver } from "@/lib/drivers";
import { SEASON_TOTAL_ROUNDS } from "@/lib/season";
import { getTeamColor } from "@/lib/utils";

interface PoleSnapshot {
  driverName: string;
  lapTime: string;
}

interface LiveFocusBannerProps {
  initialFocusGP: GrandPrixCircuit | null;
  initialPole: PoleSnapshot | null;
  initialTopDrivers: ProDriver[];
  totalRounds?: number;
}

export function LiveFocusBanner({
  initialFocusGP,
  initialPole,
  initialTopDrivers,
  totalRounds = SEASON_TOTAL_ROUNDS,
}: LiveFocusBannerProps) {
  const [focusGP, setFocusGP] = useState<GrandPrixCircuit | null>(initialFocusGP);
  const [pole, setPole] = useState<PoleSnapshot | null>(initialPole);
  const [topDrivers, setTopDrivers] = useState<ProDriver[]>(initialTopDrivers);

  useEffect(() => {
    let active = true;
    let currentIntervalMs = 60000;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const schedulePoll = (intervalMs: number) => {
      if (pollTimer && currentIntervalMs === intervalMs) return;
      if (pollTimer) clearInterval(pollTimer);
      currentIntervalMs = intervalMs;
      pollTimer = setInterval(() => void refresh(), intervalMs);
    };

    const refresh = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const [weekendRes, feedRes] = await Promise.all([
          fetch("/api/f1/weekend"),
          fetch("/api/feed/results"),
        ]);

        if (active && weekendRes.ok) {
          const wData = await weekendRes.json();
          const resolved: GrandPrixCircuit | null =
            wData.liveGP || wData.nextUpcomingGP || wData.latestCompletedGP || null;
          if (resolved) setFocusGP(resolved);
          const q0 = wData.focusDetails?.qualifyingResults?.[0];
          if (q0) {
            setPole({
              driverName: `${q0.Driver.givenName} ${q0.Driver.familyName}`,
              lapTime: q0.Q3 || q0.Q2 || q0.Q1 || "",
            });
          } else if (wData.liveGP === null) {
            setPole(null);
          }

          schedulePoll(resolved?.status === "live" ? 20000 : 60000);
        }

        if (active && feedRes.ok) {
          const fData = await feedRes.json();
          if (Array.isArray(fData?.standings?.drivers) && fData.standings.drivers.length > 0) {
            setTopDrivers(
              fData.standings.drivers.slice(0, 3).map((d: any) => ({
                id: d.profileUrl?.split("/").pop() || d.code?.toLowerCase() || String(d.rank),
                code: d.code,
                name: d.name,
                number: d.number,
                constructorId: d.constructorId || "",
                constructorName: d.constructor,
                teamColor: d.teamColor || getTeamColor(d.constructorId || d.constructor),
                country: "",
                seasonPoints: d.points,
                championshipRank: d.rank,
                speedOffset: d.paceOffsetKmH || 0,
                throttleAggression: 1,
                wins: d.wins,
              }))
            );
          }
        }
      } catch {
        // Soft fallback to SSR props
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    void refresh();
    schedulePoll(initialFocusGP?.status === "live" ? 20000 : 60000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [initialFocusGP?.status]);

  const hasPoints = topDrivers.some((d) => d.seasonPoints > 0);

  return (
    <>
      {focusGP && (
        <div className="w-full max-w-4xl mx-auto p-3.5 sm:p-4 rounded-xl bg-carbon-900/95 border border-racing-red/40 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left overflow-hidden">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <Badge
                variant={focusGP.status === "live" ? "racing" : "secondary"}
                className={`text-[10px] ${focusGP.status === "live" ? "bg-red-600 text-white animate-pulse" : ""}`}
              >
                {focusGP.status === "live"
                  ? "LIVE RACE NOW"
                  : focusGP.status === "completed"
                  ? "LATEST GRAND PRIX"
                  : "NEXT GRAND PRIX"}
              </Badge>
              <span className="text-zinc-400">
                ROUND {focusGP.round} OF {totalRounds} • {focusGP.circuitName}
              </span>
            </div>
            <p className="text-sm sm:text-base font-bold text-white whitespace-normal break-words sm:truncate">
              {focusGP.name}
              {pole ? (
                <span className="block sm:inline text-xs font-mono font-normal text-amber-400 sm:ml-2">
                  • Pole: {pole.driverName} ({pole.lapTime})
                </span>
              ) : focusGP.result?.winner ? (
                <span className="block sm:inline text-xs font-mono font-normal text-emerald-400 sm:ml-2">
                  • Winner: {focusGP.result.winner}
                </span>
              ) : focusGP.weekendInfo?.detail ? (
                <span className="block sm:inline text-xs font-mono font-normal text-zinc-400 sm:ml-2">
                  • {focusGP.weekendInfo.detail}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
            <Link href={`/races/${focusGP.round}`} className="flex-1 sm:flex-initial">
              <Button variant="secondary" size="sm" className="w-full sm:w-auto text-xs font-mono min-h-8">
                {focusGP.status === "live" ? "Live Race Center" : "Race Center"}
              </Button>
            </Link>
            <Link href="/pro/live-timing" className="flex-1 sm:flex-initial">
              <Button variant="racing" size="sm" className="w-full sm:w-auto text-xs font-mono min-h-8 gap-1 shadow-md shadow-racing-red/30">
                <Zap className="w-3 h-3 fill-white shrink-0" />
                <span>Pro Live Analytics</span>
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Championship Leaders Quick Ticker rendered inside hero slot via exported helper */}
      <span className="sr-only" data-has-points={hasPoints ? "1" : "0"} />
    </>
  );
}

export function LiveLeadersTicker({
  initialTopDrivers,
}: {
  initialTopDrivers: ProDriver[];
}) {
  const [topDrivers, setTopDrivers] = useState<ProDriver[]>(initialTopDrivers);

  useEffect(() => {
    let active = true;
    fetch("/api/feed/results")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.standings?.drivers)) return;
        setTopDrivers(
          data.standings.drivers.slice(0, 3).map((d: any) => ({
            id: d.profileUrl?.split("/").pop() || d.code?.toLowerCase() || String(d.rank),
            code: d.code,
            name: d.name,
            number: d.number,
            constructorId: d.constructorId || "",
            constructorName: d.constructor,
            teamColor: d.teamColor || getTeamColor(d.constructorId || d.constructor),
            country: "",
            seasonPoints: d.points,
            championshipRank: d.rank,
            speedOffset: d.paceOffsetKmH || 0,
            throttleAggression: 1,
            wins: d.wins,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const hasPoints = topDrivers.some((d) => d.seasonPoints > 0);

  return (
    <div className="pt-4 sm:pt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:gap-6 text-xs font-mono text-zinc-400">
      <span className="text-zinc-500 uppercase tracking-widest text-[11px]">
        {hasPoints ? "Championship Leaders:" : "2027 Grid Headliners:"}
      </span>
      {topDrivers.map((driver, idx) => (
        <Link
          key={driver.id}
          href={`/drivers/${driver.id}`}
          prefetch={false}
          className="flex items-center gap-1.5 hover:text-white transition-colors"
        >
          <span className="text-amber-400 font-bold">P{idx + 1}</span>
          <span className="text-white font-semibold">{driver.name}</span>
          <span className="text-zinc-500">
            {hasPoints ? `(${driver.seasonPoints} pts)` : `(#${driver.number} ${driver.constructorName})`}
          </span>
        </Link>
      ))}
    </div>
  );
}
