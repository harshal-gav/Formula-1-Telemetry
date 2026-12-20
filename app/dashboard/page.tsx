"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/use-subscription";
import {
  useRaces,
  useDriverStandings,
  useConstructorStandings,
  useRaceResults,
} from "@/hooks/use-jolpica";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/layout/pro-badge";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { SubscribeButton } from "@/components/pro/subscribe-button";
import {
  GrandPrixCircuit,
  findNextUpcomingGrandPrix,
  findCurrentLiveGrandPrix,
  findLatestCompletedGrandPrix,
} from "@/lib/grand-prix";
import { PRO_DRIVERS } from "@/lib/drivers";
import { SEASON_TOTAL_ROUNDS, SEASON_YEAR } from "@/lib/season";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Trophy,
  Users,
  ArrowRight,
  MapPin,
  Sparkles,
  CheckCircle2,
  Clock,
  Flag,
} from "lucide-react";
import { formatRaceDate, getTeamColor } from "@/lib/utils";

interface WeekendApiResponse {
  timestamp: string;
  liveGP: GrandPrixCircuit | null;
  nextUpcomingGP: GrandPrixCircuit | null;
  latestCompletedGP: GrandPrixCircuit | null;
  focusDetails?: {
    sessions?: Array<{
      name: string;
      type: string;
      dateStart: string;
      status: "completed" | "live" | "upcoming";
    }>;
    qualifyingResults?: Array<{
      position: string;
      Driver: { givenName: string; familyName: string; code?: string };
      Constructor: { name: string };
      Q3?: string;
      Q2?: string;
      Q1?: string;
    }>;
  } | null;
  liveRaceSummary?: {
    isLive: boolean;
    sessionName: string;
    currentLap: number;
    totalLaps: number;
    trackStatus: string;
    weather: {
      trackTemp: number;
      airTemp: number;
      condition: string;
    };
    topDrivers: Array<{
      position: number;
      code: string;
      fullName: string;
      teamColor: string;
      gapToLeader: string;
      tyreCompound: string;
      tyreAge: number;
      lastLapTime: string;
    }>;
  } | null;
}

const FALLBACK_CONSTRUCTOR_ROWS = [
  { position: "1", id: "mercedes", name: "Mercedes", points: "0", wins: "0" },
  { position: "2", id: "ferrari", name: "Ferrari", points: "0", wins: "0" },
  { position: "3", id: "red_bull", name: "Red Bull Racing", points: "0", wins: "0" },
  { position: "4", id: "mclaren", name: "McLaren", points: "0", wins: "0" },
  { position: "5", id: "rb", name: "RB F1 Team", points: "0", wins: "0" },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const { isPro } = useSubscription();
  const queryClient = useQueryClient();

  const { data: weekendData, isLoading: weekendLoading } = useQuery<WeekendApiResponse>({
    queryKey: ["f1", "weekend"],
    queryFn: async () => {
      const res = await fetch("/api/f1/weekend");
      if (!res.ok) throw new Error("Failed to load live weekend status");
      return res.json();
    },
    staleTime: (query) => (query.state.data?.liveRaceSummary?.isLive ? 15 * 1000 : 60 * 1000),
    refetchInterval: (query) =>
      query.state.data?.liveRaceSummary?.isLive || query.state.data?.liveGP ? 20000 : 60000,
    refetchIntervalInBackground: false,
  });

  // Real-time SSE live stream locally; in production Dashboard uses Edge-cached /api/telemetry/live?slim=1 polling
  const liveGpId = weekendData?.liveGP?.id;
  const liveGpRound = weekendData?.liveGP?.round;
  const isLiveRaceStream = Boolean(weekendData?.liveRaceSummary?.isLive || weekendData?.liveGP);
  useEffect(() => {
    const allowSSE =
      process.env.NEXT_PUBLIC_ENABLE_SSE === "1" ||
      (typeof window !== "undefined" &&
        (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"));
    if (!liveGpId || liveGpRound === undefined) return;

    const applyDelta = (delta: any) => {
      if (!delta?.latestFrame?.rows) return;
      queryClient.setQueryData<WeekendApiResponse>(["f1", "weekend"], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          liveRaceSummary: {
            isLive: Boolean(delta.session?.isLive),
            sessionName: delta.session?.sessionName || "Race",
            currentLap: delta.latestFrame.lap,
            totalLaps: delta.totalLaps,
            trackStatus: delta.latestFrame.flagStatus,
            weather: {
              trackTemp: delta.weather?.trackTemp ?? 30,
              airTemp: delta.weather?.airTemp ?? 26,
              condition: delta.weather?.condition ?? "CLEAR",
            },
            topDrivers: (delta.latestFrame.rows as any[]).slice(0, 10).map((r) => ({
              position: r.position,
              code: r.code,
              fullName: r.fullName,
              teamColor: r.teamColor,
              gapToLeader: r.gapToLeader,
              tyreCompound: r.tyreCompound,
              tyreAge: r.tyreAge,
              lastLapTime: r.lastLapTime,
            })),
          },
        };
      });
    };

    if (allowSSE) {
      const es = new EventSource(
        `/api/telemetry/live/stream?gpId=${encodeURIComponent(liveGpId)}&round=${liveGpRound}`
      );
      es.onmessage = (evt) => {
        try {
          applyDelta(JSON.parse(evt.data));
        } catch {}
      };
      return () => es.close();
    }

    if (!isLiveRaceStream) return;
    let stopped = false;
    const pollSlim = async () => {
      if (stopped || (typeof document !== "undefined" && document.visibilityState !== "visible")) return;
      try {
        const res = await fetch(
          `/api/telemetry/live?gpId=${encodeURIComponent(liveGpId)}&round=${liveGpRound}&slim=1`
        );
        if (res.ok) applyDelta(await res.json());
      } catch {}
    };
    const timer = setInterval(pollSlim, 6000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [liveGpId, liveGpRound, isLiveRaceStream, queryClient]);

  const seasonStr = String(SEASON_YEAR);
  const { data: races, isLoading: racesLoading } = useRaces(seasonStr);
  const { data: driverStandings, isLoading: driversLoading } = useDriverStandings(seasonStr);
  const { data: constructorStandings, isLoading: constrLoading } = useConstructorStandings(seasonStr);
  const { data: lastRace, isLoading: lastRaceLoading } = useRaceResults(seasonStr, "last");

  const now = new Date();
  const fallbackLive = weekendData?.liveGP ?? findCurrentLiveGrandPrix(undefined, now);
  const fallbackUpcoming = weekendData?.nextUpcomingGP ?? findNextUpcomingGrandPrix(undefined, now);
  const fallbackLast = weekendData?.latestCompletedGP ?? findLatestCompletedGrandPrix(undefined, now);

  const matchJolpicaRace = (round?: number | string) =>
    round
      ? races?.find(
          (r) =>
            r.round?.toString() === round.toString() &&
            (!r.season || Number(r.season) === SEASON_YEAR)
        )
      : undefined;

  const liveMatch = matchJolpicaRace(fallbackLive?.round);
  const upcomingMatch = matchJolpicaRace(fallbackUpcoming?.round);

  const activeLive = fallbackLive
    ? {
        round: fallbackLive.round.toString(),
        raceName: liveMatch?.raceName || fallbackLive.name,
        circuitName: liveMatch?.Circuit.circuitName || fallbackLive.circuitName,
        country: liveMatch?.Circuit.Location.country || fallbackLive.country,
        locality: liveMatch?.Circuit.Location.locality || fallbackLive.locality || fallbackLive.country,
        date: fallbackLive.date,
        time: fallbackLive.time || liveMatch?.time || "14:00:00Z",
        weekendInfo: fallbackLive.weekendInfo,
      }
    : null;

  const activeUpcoming = fallbackUpcoming
    ? {
        round: fallbackUpcoming.round.toString(),
        raceName: upcomingMatch?.raceName || fallbackUpcoming.name,
        circuitName: upcomingMatch?.Circuit.circuitName || fallbackUpcoming.circuitName,
        country: upcomingMatch?.Circuit.Location.country || fallbackUpcoming.country,
        locality:
          upcomingMatch?.Circuit.Location.locality ||
          fallbackUpcoming.locality ||
          fallbackUpcoming.country,
        date: fallbackUpcoming.date,
        time: fallbackUpcoming.time || upcomingMatch?.time || "14:00:00Z",
      }
    : null;

  const focusSessions = weekendData?.focusDetails?.sessions || [];
  const focusQualiTop = weekendData?.focusDetails?.qualifyingResults?.slice(0, 3) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Welcome Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Paddock Overview
            </h1>
            {isPro ? <ProBadge /> : <Badge variant="secondary" className="font-mono text-xs">FREE PASS</Badge>}
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Welcome back, <span className="text-zinc-200 font-semibold">{user?.displayName || user?.email || "Racer"}</span>.
            Real-time {SEASON_YEAR} championship pulse and standings.
          </p>
        </div>

        {!isPro && (
          <div className="w-full sm:w-auto">
            <SubscribeButton
              size="sm"
              text={`Unlock ${SEASON_YEAR} Pro ($9.99/mo)`}
              className="sm:w-auto text-xs px-4"
            />
          </div>
        )}
      </div>

      {!isPro && (
        <ProMarketingCard
          compact
          title={`Upgrade Your Paddock to ${SEASON_YEAR} Pro Analytics`}
          subtitle="Unlock live 60fps 22-car track maps, dual-driver 350kW Overtake telemetry, tyre degradation cliffs, 4x session replay & AI podium predictions right now."
          contextTag="INSTANT PRO CHECKOUT"
        />
      )}

      {/* Main Grid: Live / Upcoming Grand Prix & Latest Podium */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Weekend / Next Grand Prix Card */}
        <div className="lg:col-span-2">
          {racesLoading && weekendLoading && !activeLive && !activeUpcoming ? (
            <Skeleton className="w-full h-64" />
          ) : activeLive ? (
            <Card className="border-red-500/60 bg-gradient-to-br from-carbon-900 via-red-950/20 to-carbon-950 shadow-xl relative overflow-hidden h-full flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-64 h-64 bg-red-600/15 rounded-full blur-3xl pointer-events-none" />

              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="racing" className="text-[10px] font-mono bg-red-600 text-white animate-pulse">
                    {activeLive.weekendInfo?.label || "LIVE WEEKEND"} • ROUND {activeLive.round}
                  </Badge>
                  <span className="text-xs font-mono text-red-400 font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                    {activeLive.weekendInfo?.stage === "race_live" ||
                    activeLive.weekendInfo?.stage === "session_live"
                      ? activeLive.weekendInfo.detail
                      : "RACE WEEKEND UNDERWAY"}
                  </span>
                </div>
                <CardTitle className="text-2xl sm:text-3xl font-black text-white mt-2">
                  {activeLive.raceName}
                </CardTitle>
                <CardDescription className="text-xs text-zinc-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-racing-red" />
                  {activeLive.circuitName}, {activeLive.country}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px] uppercase">Venue</span>
                    <span className="text-zinc-200 font-bold">
                      {activeLive.locality}, {activeLive.country}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px] uppercase">Grand Prix Lights Out</span>
                    <span className="text-zinc-200 font-bold">
                      {formatRaceDate(activeLive.date, activeLive.time)} • {activeLive.time.slice(0, 5)} UTC
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-red-500/30 col-span-2 sm:col-span-1">
                    <span className="text-zinc-500 block text-[10px] uppercase">Weekend Status</span>
                    <span className="text-red-400 font-bold">
                      {activeLive.weekendInfo?.detail || "Session Active"}
                    </span>
                  </div>
                </div>

                {/* Weekend Session Strip */}
                {focusSessions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {focusSessions.map((sess) => (
                      <div
                        key={sess.name}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-mono flex items-center gap-1.5 ${
                          sess.status === "live"
                            ? "border-red-500 bg-red-500/15 text-red-300 animate-pulse"
                            : sess.status === "completed"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-zinc-700 bg-zinc-950/80 text-zinc-300"
                        }`}
                      >
                        {sess.status === "completed" ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span className="font-semibold">{sess.name}</span>
                        <span className="text-[10px] opacity-80">
                          {sess.status === "live"
                            ? "LIVE"
                            : sess.status === "completed"
                            ? "DONE"
                            : `${sess.dateStart.slice(11, 16)} UTC`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pole & Front Row Snapshot when Qualifying Finished */}
                {focusQualiTop.length > 0 && !weekendData?.liveRaceSummary?.isLive && (
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800/90 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
                    <span className="text-amber-400 font-bold flex items-center gap-1">
                      <Flag className="w-3.5 h-3.5" />
                      STARTING GRID:
                    </span>
                    {focusQualiTop.map((q) => (
                      <span key={q.position} className="text-zinc-200">
                        <strong className="text-amber-400">P{q.position}</strong>{" "}
                        {q.Driver.familyName}{" "}
                        <span className="text-zinc-500">({q.Q3 || q.Q2 || q.Q1 || "--"})</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Real-Time Live Race Order Ticker */}
                {weekendData?.liveRaceSummary?.isLive && (
                  <div className="p-3 rounded-lg bg-zinc-950/90 border border-red-500/40 space-y-2 text-xs font-mono">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-1.5">
                      <span className="text-red-400 font-bold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                        LIVE {weekendData.liveRaceSummary.sessionName.toUpperCase()} • LAP{" "}
                        {weekendData.liveRaceSummary.currentLap}/
                        {weekendData.liveRaceSummary.totalLaps}
                      </span>
                      <span className="text-zinc-300 text-[11px]">
                        Track: <strong className="text-white">{weekendData.liveRaceSummary.trackStatus}</strong>{" "}
                        • {weekendData.liveRaceSummary.weather.trackTemp}°C
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      {weekendData.liveRaceSummary.topDrivers.slice(0, 5).map((drv) => (
                        <div
                          key={drv.code}
                          className="px-2.5 py-1.5 rounded bg-zinc-900/90 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-amber-400 font-bold">P{drv.position}</span>
                            <span
                              className="w-1.5 h-3.5 rounded-full shrink-0"
                              style={{ backgroundColor: drv.teamColor }}
                            />
                            <span className="text-white font-bold truncate">{drv.code}</span>
                          </div>
                          <span className="text-zinc-400 text-[11px] shrink-0">
                            {drv.gapToLeader}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link href={`/races/${activeLive.round}`}>
                    <Button variant="racing" size="sm" className="text-xs gap-1.5">
                      <span>Race Center & Grid</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Link href="/pro/live-timing">
                    <Button variant="outline" size="sm" className="text-xs gap-1.5 text-racing-cyan border-cyan-500/40">
                      <Sparkles className="w-3.5 h-3.5" />
                      Live Timing & Telemetry
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : activeUpcoming ? (
            <Card className="border-racing-red/40 bg-gradient-to-br from-carbon-900 via-carbon-900 to-carbon-950 shadow-xl relative overflow-hidden h-full flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-64 h-64 bg-racing-red/10 rounded-full blur-3xl pointer-events-none" />

              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="racing" className="text-[10px] font-mono">
                    NEXT GRAND PRIX • ROUND {activeUpcoming.round}
                  </Badge>
                  <span className="text-xs font-mono text-zinc-400">
                    {formatRaceDate(activeUpcoming.date, activeUpcoming.time)}
                  </span>
                </div>
                <CardTitle className="text-2xl sm:text-3xl font-black text-white mt-2">
                  {activeUpcoming.raceName}
                </CardTitle>
                <CardDescription className="text-xs text-zinc-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-racing-red" />
                  {activeUpcoming.circuitName}, {activeUpcoming.country}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px] uppercase">Venue</span>
                    <span className="text-zinc-200 font-bold">
                      {activeUpcoming.locality}, {activeUpcoming.country}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px] uppercase">Session Start</span>
                    <span className="text-zinc-200 font-bold">
                      {activeUpcoming.time || "14:00:00Z"}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-950/80 border border-zinc-800 col-span-2 sm:col-span-1">
                    <span className="text-zinc-500 block text-[10px] uppercase">Track Status</span>
                    <span className="text-emerald-400 font-bold">Scheduled</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link href={`/races/${activeUpcoming.round}`}>
                    <Button variant="secondary" size="sm" className="text-xs gap-1.5">
                      <span>Race Details & Timetable</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Link href="/pro/predictor">
                    <Button variant="outline" size="sm" className="text-xs gap-1.5 text-amber-400 border-amber-500/40">
                      <Sparkles className="w-3.5 h-3.5" />
                      View AI Win Probabilities
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-amber-500/40 bg-gradient-to-br from-carbon-900 via-carbon-900 to-carbon-950 shadow-xl relative overflow-hidden h-full flex flex-col justify-between">
              <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-[10px] font-mono text-amber-400 border-amber-500/40">
                    {SEASON_YEAR} WORLD CHAMPIONSHIP
                  </Badge>
                  <span className="text-xs font-mono text-emerald-400 font-bold">SEASON CONCLUDED</span>
                </div>
                <CardTitle className="text-2xl sm:text-3xl font-black text-white mt-2">
                  Championship Season Complete
                </CardTitle>
                <CardDescription className="text-xs text-zinc-300 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  All {SEASON_TOTAL_ROUNDS} Grand Prix rounds completed. Telemetry and classifications finalized.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link href="/standings">
                    <Button variant="secondary" size="sm" className="text-xs gap-1.5">
                      <span>View Final Standings</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Link href="/races">
                    <Button variant="outline" size="sm" className="text-xs gap-1.5">
                      Explore Season Calendar
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Latest Completed Race Podium Finish */}
        <div>
          {lastRaceLoading && !fallbackLast ? (
            <Skeleton className="w-full h-64" />
          ) : lastRace && lastRace.Results && lastRace.Results.length > 0 ? (
            <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl h-full flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-center">
                  <Badge variant="outline" className="text-[10px] font-mono">LATEST RESULT</Badge>
                  <span className="text-[11px] font-mono text-zinc-500">R{lastRace.round}</span>
                </div>
                <CardTitle className="text-base font-bold text-white mt-1">
                  {lastRace.raceName}
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">
                {lastRace.Results.slice(0, 3).map((result, idx) => (
                  <div
                    key={result.number}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] ${
                          idx === 0
                            ? "bg-amber-400 text-black font-extrabold"
                            : idx === 1
                            ? "bg-zinc-200 text-black"
                            : "bg-amber-700 text-white"
                        }`}
                      >
                        P{result.position}
                      </span>
                      <div>
                        <span className="font-bold text-white block">
                          {result.Driver.givenName} {result.Driver.familyName}
                        </span>
                        <span className="text-zinc-500 text-[10px]">
                          {result.Constructor.name}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-zinc-200 font-bold block">+{result.points} pts</span>
                      <span className="text-zinc-500 text-[10px]">
                        {result.Time?.time || result.status}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : fallbackLast && fallbackLast.result ? (
            <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl h-full flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-center">
                  <Badge variant="outline" className="text-[10px] font-mono">LATEST RESULT</Badge>
                  <span className="text-[11px] font-mono text-zinc-500">R{fallbackLast.round}</span>
                </div>
                <CardTitle className="text-base font-bold text-white mt-1">
                  {fallbackLast.name}
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] bg-amber-400 text-black font-extrabold">
                      P1
                    </span>
                    <div>
                      <span className="font-bold text-white block">{fallbackLast.result.winner}</span>
                      <span className="text-zinc-500 text-[10px]">{fallbackLast.result.team}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-zinc-200 font-bold block">+25 pts</span>
                    <span className="text-zinc-500 text-[10px]">{fallbackLast.result.winningTime}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] bg-zinc-200 text-black">
                      P2
                    </span>
                    <span className="font-bold text-white block">{fallbackLast.result.p2}</span>
                  </div>
                  <span className="text-zinc-200 font-bold block">+18 pts</span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] bg-amber-700 text-white">
                      P3
                    </span>
                    <span className="font-bold text-white block">{fallbackLast.result.p3}</span>
                  </div>
                  <span className="text-zinc-200 font-bold block">+15 pts</span>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl h-full flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-center">
                  <Badge variant="outline" className="text-[10px] font-mono text-racing-cyan border-cyan-500/40">
                    {SEASON_YEAR} SEASON BUILD-UP
                  </Badge>
                  <span className="text-[11px] font-mono text-zinc-500">{SEASON_TOTAL_ROUNDS} ROUNDS</span>
                </div>
                <CardTitle className="text-base font-bold text-white mt-1">
                  Pre-Season Testing &amp; Title Defense
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-3 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                  <span className="text-zinc-500 text-[10px] uppercase block">Official Pre-Season Test</span>
                  <span className="font-bold text-white block">Bahrain International Circuit (Sakhir)</span>
                  <span className="text-racing-cyan text-[11px] block">February 24–27, 2027</span>
                </div>
                <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                  <span className="text-zinc-500 text-[10px] uppercase block">Defending Champions</span>
                  <span className="font-bold text-amber-400 block">Andrea Kimi Antonelli &amp; Mercedes</span>
                  <span className="text-zinc-400 text-[11px] block">2027 Grid: 11 Teams • 22 Drivers • 10 Sprints</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Standings Row: Top 5 Drivers & Constructors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Users className="w-4 h-4 text-racing-red" />
                Driver Championship Leaders
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Top 5 title contenders in the {SEASON_YEAR} season.
              </CardDescription>
            </div>
            <Link href="/standings">
              <Button variant="ghost" size="sm" className="text-xs text-zinc-400 hover:text-white">
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {driversLoading && !driverStandings ? (
              <div className="p-4 space-y-2">
                <Skeleton className="w-full h-8" />
                <Skeleton className="w-full h-8" />
                <Skeleton className="w-full h-8" />
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/60 font-mono text-xs">
                {(driverStandings && driverStandings.length > 0
                  ? driverStandings.slice(0, 5).map((row) => ({
                      key: row.Driver.driverId,
                      pos: row.position,
                      color: getTeamColor(row.Constructors[0]?.constructorId),
                      name: `${row.Driver.givenName} ${row.Driver.familyName}`,
                      team: row.Constructors[0]?.name || "",
                      points: row.points,
                      wins: Number(row.wins),
                    }))
                  : PRO_DRIVERS.slice(0, 5).map((d) => ({
                      key: d.id,
                      pos: d.championshipRank.toString(),
                      color: d.teamColor,
                      name: d.name,
                      team: d.constructorName,
                      points: d.seasonPoints.toString(),
                      wins: d.wins,
                    }))
                ).map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between py-2.5 px-6 hover:bg-zinc-800/30"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-4 text-center font-bold text-zinc-400">{row.pos}</span>
                      <span className="w-1 h-4 rounded-full" style={{ backgroundColor: row.color }} />
                      <div>
                        <span className="font-bold text-white">{row.name}</span>
                        <span className="text-zinc-500 text-[10px] block sm:inline sm:ml-2">{row.team}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-white">{row.points} pts</span>
                      <span className="text-[10px] text-zinc-500 block">
                        {row.wins} {row.wins === 1 ? "win" : "wins"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-zinc-800 bg-carbon-900/90 shadow-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                Constructor Championship
              </CardTitle>
              <CardDescription className="text-xs text-zinc-400">
                Top teams battling for the world crown.
              </CardDescription>
            </div>
            <Link href="/standings">
              <Button variant="ghost" size="sm" className="text-xs text-zinc-400 hover:text-white">
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {constrLoading && !constructorStandings ? (
              <div className="p-4 space-y-2">
                <Skeleton className="w-full h-8" />
                <Skeleton className="w-full h-8" />
                <Skeleton className="w-full h-8" />
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/60 font-mono text-xs">
                {(constructorStandings && constructorStandings.length > 0
                  ? constructorStandings.slice(0, 5).map((row) => ({
                      key: row.Constructor.constructorId,
                      pos: row.position,
                      color: getTeamColor(row.Constructor.constructorId),
                      name: row.Constructor.name,
                      points: row.points,
                      wins: row.wins,
                    }))
                  : FALLBACK_CONSTRUCTOR_ROWS.map((c) => ({
                      key: c.id,
                      pos: c.position,
                      color: getTeamColor(c.id),
                      name: c.name,
                      points: c.points,
                      wins: c.wins,
                    }))
                ).map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between py-2.5 px-6 hover:bg-zinc-800/30"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-4 text-center font-bold text-zinc-400">{row.pos}</span>
                      <span className="w-1.5 h-4 rounded-full" style={{ backgroundColor: row.color }} />
                      <span className="font-bold text-white">{row.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-white">{row.points} pts</span>
                      <span className="text-[10px] text-zinc-500 block">{row.wins} wins</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Pro Suite Quick Jump & Benefit Callout */}
      <div className="rounded-xl border border-racing-red/40 bg-gradient-to-r from-carbon-900 via-zinc-950 to-carbon-950 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-white">
                Complete Pro Telemetry &amp; Strategy Suite (All 6 Tools)
              </h3>
              <ProBadge />
            </div>
            <p className="text-xs text-zinc-400">
              Live SSE 60fps Circuit Map, Dual-Car ECU Telemetry Overlays, Lap Pace Consistency, Tyre Degradation Modeling, Session Replays &amp; AI Outcome Predictor.
            </p>
          </div>
          {!isPro && (
            <Link href="/pricing" className="shrink-0">
              <Button variant="racing" size="sm" className="text-xs font-bold gap-1.5 shadow-md shadow-racing-red/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Unlock All 6 Tools ($9.99/mo)</span>
              </Button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <Link href="/pro/live-timing" className="block">
            <Button variant="racing" size="sm" className="w-full text-xs">
              Live 60fps Map
            </Button>
          </Link>
          <Link href="/pro/telemetry" className="block">
            <Button variant="secondary" size="sm" className="w-full text-xs">
              Telemetry Trace
            </Button>
          </Link>
          <Link href="/pro/laps" className="block">
            <Button variant="secondary" size="sm" className="w-full text-xs">
              Lap Charts
            </Button>
          </Link>
          <Link href="/pro/strategy" className="block">
            <Button variant="secondary" size="sm" className="w-full text-xs">
              Tyre Strategy
            </Button>
          </Link>
          <Link href="/pro/replay" className="block">
            <Button variant="secondary" size="sm" className="w-full text-xs">
              Replay Tower
            </Button>
          </Link>
          <Link href="/pro/predictor" className="block">
            <Button variant="secondary" size="sm" className="w-full text-xs">
              AI Predictor
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
