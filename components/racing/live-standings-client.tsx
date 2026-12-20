"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Users, Shield, ArrowRight } from "lucide-react";
import { ProDriver } from "@/lib/drivers";
import { getTeamColor } from "@/lib/utils";
import { SEASON_YEAR } from "@/lib/season";

interface ConstructorRow {
  position: string;
  id: string;
  name: string;
  points: string;
  wins: string;
  color: string;
}

export function LiveStandingsTables({
  initialDrivers,
  initialConstructors,
}: {
  initialDrivers: ProDriver[];
  initialConstructors: ConstructorRow[];
}) {
  const [driversList, setDriversList] = useState<ProDriver[]>(initialDrivers);
  const [constructorsList, setConstructorsList] = useState<ConstructorRow[]>(initialConstructors);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const syncFeed = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/feed/results");
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;

        if (Array.isArray(data?.standings?.drivers) && data.standings.drivers.length > 0) {
          setDriversList(
            data.standings.drivers.map((d: any) => ({
              id: d.profileUrl?.split("/").pop() || d.code?.toLowerCase() || String(d.rank),
              code: d.code,
              name: d.name,
              number: d.number,
              constructorId: d.constructorId || "",
              constructorName: d.constructor,
              teamColor: d.teamColor || getTeamColor(d.constructorId || d.constructor),
              country: "",
              seasonPoints: Number(d.points) || 0,
              championshipRank: Number(d.rank) || 1,
              speedOffset: Number(d.paceOffsetKmH) || 0,
              throttleAggression: 1.0,
              wins: Number(d.wins) || 0,
            }))
          );
        }
        if (
          Array.isArray(data?.standings?.constructors) &&
          data.standings.constructors.length > 0
        ) {
          setConstructorsList(data.standings.constructors);
        }
        if (data?.lastUpdated) {
          setLastSyncedAt(data.lastUpdated);
        }
      } catch {
        // Keep initial SSR standings on error
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void syncFeed();
    };

    void syncFeed();
    const timer = setInterval(syncFeed, 60000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="space-y-8">
      {/* 1. Driver Standings Section */}
      <section aria-label="Drivers' Championship Standings" className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-racing-red" />
            <span>Drivers&apos; World Championship Standings</span>
          </h2>
          <div className="flex items-center gap-3 text-xs font-mono text-zinc-500">
            {lastSyncedAt && (
              <span className="text-emerald-400 text-[11px]">
                • LIVE SYNCED
              </span>
            )}
            <span>{driversList.length} DRIVERS</span>
          </div>
        </div>

        <Card className="border-zinc-800 bg-carbon-900 shadow-xl overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left font-mono text-xs">
                <caption className="sr-only">
                  Official {SEASON_YEAR} Formula 1 Drivers&apos; Championship Standings Table
                </caption>
                <thead className="bg-zinc-950 text-zinc-400 text-[11px] uppercase tracking-wider border-b border-zinc-800">
                  <tr>
                    <th scope="col" className="py-2.5 px-3 sm:px-4 text-center w-12">Pos</th>
                    <th scope="col" className="py-2.5 px-3 sm:px-4">Driver</th>
                    <th scope="col" className="py-2.5 px-3 sm:px-4 hidden md:table-cell">Constructor</th>
                    <th scope="col" className="py-2.5 px-3 text-center hidden sm:table-cell">Wins</th>
                    <th scope="col" className="py-2.5 px-3 sm:px-4 text-right">Points</th>
                    <th scope="col" className="py-2.5 px-3 text-center w-16">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                  {driversList.map((driver) => {
                    const matchedInitial = initialDrivers.find(
                      (init) => init.id === driver.id || init.code === driver.code
                    );
                    const teamColor =
                      matchedInitial?.teamColor ||
                      driver.teamColor ||
                      getTeamColor(driver.constructorId);

                    return (
                      <tr key={driver.id} className="hover:bg-zinc-800/30 transition-colors">
                        <td className="py-2.5 px-3 sm:px-4 text-center font-bold text-white">
                          <span
                            className={`inline-block w-6 text-center ${
                              driver.championshipRank === 1
                                ? "text-amber-400 font-extrabold"
                                : driver.championshipRank === 2
                                ? "text-zinc-200"
                                : driver.championshipRank === 3
                                ? "text-amber-700"
                                : "text-zinc-400"
                            }`}
                          >
                            P{driver.championshipRank}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 sm:px-4 font-bold text-white">
                          <Link
                            href={`/drivers/${driver.id}`}
                            prefetch={false}
                            className="flex items-center gap-2 hover:text-racing-red transition-colors"
                          >
                            <span
                              className="w-1.5 h-4 rounded-full shrink-0"
                              style={{ backgroundColor: teamColor }}
                            />
                            <span>{driver.name}</span>
                            <span className="text-[10px] text-zinc-500 font-normal hidden sm:inline">
                              #{driver.number}
                            </span>
                          </Link>
                        </td>
                        <td className="py-2.5 px-3 sm:px-4 text-zinc-400 hidden md:table-cell">
                          {driver.constructorName}
                        </td>
                        <td className="py-2.5 px-3 text-center text-zinc-400 hidden sm:table-cell">
                          {driver.wins}
                        </td>
                        <td className="py-2.5 px-3 sm:px-4 text-right font-black text-white text-sm">
                          {driver.seasonPoints}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <Link
                            href={`/drivers/${driver.id}`}
                            prefetch={false}
                            className="text-xs text-racing-cyan hover:underline inline-flex items-center gap-0.5"
                          >
                            <span>Trace</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 2. Constructor Standings Section */}
      <section aria-label="Constructors' Championship Standings" className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-400" />
            <span>Constructors&apos; World Championship Standings</span>
          </h2>
          <span className="text-xs font-mono text-zinc-500">
            {constructorsList.length} CONSTRUCTORS
          </span>
        </div>

        <Card className="border-zinc-800 bg-carbon-900 shadow-xl overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left font-mono text-xs">
                <caption className="sr-only">
                  Official {SEASON_YEAR} Formula 1 Constructors&apos; Championship Standings Table
                </caption>
                <thead className="bg-zinc-950 text-zinc-400 text-[11px] uppercase tracking-wider border-b border-zinc-800">
                  <tr>
                    <th scope="col" className="py-2.5 px-3 sm:px-4 text-center w-12">Pos</th>
                    <th scope="col" className="py-2.5 px-3 sm:px-4">Constructor</th>
                    <th scope="col" className="py-2.5 px-3 text-center">Race Victories</th>
                    <th scope="col" className="py-2.5 px-3 sm:px-4 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                  {constructorsList.map((team) => (
                    <tr key={team.id} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="py-2.5 px-3 sm:px-4 text-center font-bold text-white">
                        <span
                          className={`inline-block w-6 text-center ${
                            team.position === "1"
                              ? "text-amber-400 font-extrabold"
                              : team.position === "2"
                              ? "text-zinc-200"
                              : team.position === "3"
                              ? "text-amber-700"
                              : "text-zinc-400"
                          }`}
                        >
                          P{team.position}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 font-bold text-white">
                        <Link
                          href={`/teams/${team.id}`}
                          prefetch={false}
                          className="flex items-center gap-2 hover:text-racing-red transition-colors"
                        >
                          <span
                            className="w-1.5 h-4 rounded-full shrink-0"
                            style={{ backgroundColor: team.color }}
                          />
                          <span>{team.name}</span>
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 text-center text-zinc-300 font-medium">
                        {team.wins} wins
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-black text-white text-sm">
                        {team.points} pts
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
