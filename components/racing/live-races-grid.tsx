"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Calendar, MapPin, ChevronRight, Flag, Activity } from "lucide-react";
import { GrandPrixCircuit } from "@/lib/grand-prix";

export function LiveRacesGrid({ initialRaces }: { initialRaces: GrandPrixCircuit[] }) {
  const [races, setRaces] = useState<GrandPrixCircuit[]>(initialRaces);

  useEffect(() => {
    let active = true;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let currentIntervalMs = 60000;

    const schedulePoll = (intervalMs: number) => {
      if (pollTimer && currentIntervalMs === intervalMs) return;
      if (pollTimer) clearInterval(pollTimer);
      currentIntervalMs = intervalMs;
      pollTimer = setInterval(() => void syncRaces(), intervalMs);
    };

    const syncRaces = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/f1/weekend");
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !Array.isArray(data?.races) || data.races.length === 0) return;

        const nextRaces = data.races as GrandPrixCircuit[];
        setRaces(nextRaces);
        schedulePoll(nextRaces.some((r) => r.status === "live") ? 20000 : 60000);
      } catch {
        // Keep initial SSR calendar on transient failure
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void syncRaces();
    };

    void syncRaces();
    schedulePoll(initialRaces.some((r) => r.status === "live") ? 20000 : 60000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [initialRaces]);

  return (
    <section aria-label="Grand Prix Rounds" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {races.filter((r) => r.round > 0).map((race) => {
        const isLive = race.status === "live";
        const isCompleted = race.status === "completed";

        return (
          <article key={race.round}>
            <Link href={`/races/${race.round}`} prefetch={false}>
              <Card className="hover:border-zinc-700 transition-all hover:-translate-y-1 bg-carbon-900/90 group h-full">
                <CardContent className="p-5 flex flex-col justify-between h-full space-y-4">
                  <div className="flex items-start justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-500">
                        ROUND {race.round}
                      </span>
                      <Badge
                        variant={isLive ? "racing" : isCompleted ? "secondary" : "outline"}
                        className={`text-[10px] ${isLive ? "bg-red-600 text-white animate-pulse" : ""}`}
                      >
                        {race.weekendInfo?.label || (isLive ? "LIVE NOW" : isCompleted ? "COMPLETED" : "UPCOMING")}
                      </Badge>
                      {race.sprintWeekend && (
                        <Badge variant="outline" className="text-[10px] font-mono text-amber-400 border-amber-500/40">
                          SPRINT
                        </Badge>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors shrink-0" />
                  </div>

                  <div>
                    <h2 className="font-extrabold text-lg text-white group-hover:text-racing-red transition-colors tracking-tight">
                      {race.name}
                    </h2>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-1 font-mono">
                      <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      <span>{race.circuitName}</span>
                      <span>•</span>
                      <span>{race.country}</span>
                    </div>
                    {race.result ? (
                      <div className="mt-2 text-xs font-mono text-amber-400 font-semibold flex items-center gap-1">
                        <Flag className="w-3 h-3 text-racing-red" />
                        <span>Winner: {race.result.winner}</span>
                      </div>
                    ) : isLive ? (
                      <div className="mt-2 text-xs font-mono text-red-400 font-semibold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-racing-red animate-ping shrink-0" />
                        <span>{race.weekendInfo?.detail || "Race Weekend in Progress"}</span>
                      </div>
                    ) : (
                      <div className="mt-2 text-xs font-mono text-zinc-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-zinc-600" />
                        <span>Race Date: {race.date}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-3 border-t border-zinc-800/80 text-xs font-mono text-zinc-400">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Circuit Specs:</span>
                      <span className="text-zinc-200">{race.lapDistanceMeters}m • {race.turns} Turns</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Speed Trap:</span>
                      <span className="text-amber-400 font-semibold">{race.topSpeedTrapKmH} km/h</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Overtaking:</span>
                      <span className="text-zinc-300">{race.overtakingDifficulty} ({race.drsZones} Zones)</span>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between text-xs font-mono text-racing-cyan">
                    <span className="flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5" />
                      <span>Telemetry Profile</span>
                    </span>
                    <span className="text-[11px] text-zinc-500">Lap Record: {race.lapRecord.time}</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </article>
        );
      })}
    </section>
  );
}
