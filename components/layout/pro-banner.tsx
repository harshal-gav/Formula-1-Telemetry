"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Zap, ArrowRight, Flag, Radio } from "lucide-react";
import { useSubscription } from "@/hooks/use-subscription";
import { SEASON_YEAR } from "@/lib/season";
import {
  GrandPrixCircuit,
  findFocusGrandPrix,
  getDynamicGrandPrixList,
} from "@/lib/grand-prix";

interface BannerLiveSummary {
  isLive: boolean;
  sessionName: string;
  currentLap: number;
  totalLaps: number;
  topLeader?: string;
}

const BANNER_CACHE_KEY = "f1_banner_weekend_v2";

export function ProBanner() {
  const { isPro } = useSubscription();
  const [focusGP, setFocusGP] = useState<GrandPrixCircuit | null>(null);
  const [liveSummary, setLiveSummary] = useState<BannerLiveSummary | null>(null);

  useEffect(() => {
    const gps = getDynamicGrandPrixList();
    setFocusGP(findFocusGrandPrix(gps) || null);

    let active = true;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let currentIntervalMs = 60000;

    const schedulePoll = (intervalMs: number) => {
      if (pollTimer && currentIntervalMs === intervalMs) return;
      if (pollTimer) clearInterval(pollTimer);
      currentIntervalMs = intervalMs;
      pollTimer = setInterval(() => fetchLatest(true), intervalMs);
    };

    const applyData = (data: any) => {
      if (!active || !data) return;
      const resolved: GrandPrixCircuit | null =
        data.liveGP || data.latestCompletedGP || data.nextUpcomingGP || null;
      if (resolved) setFocusGP(resolved);
      if (data.liveRaceSummary?.isLive) {
        const p1 = data.liveRaceSummary.topDrivers?.[0];
        setLiveSummary({
          isLive: true,
          sessionName: data.liveRaceSummary.sessionName || "Race",
          currentLap: data.liveRaceSummary.currentLap,
          totalLaps: data.liveRaceSummary.totalLaps,
          topLeader: p1 ? `${p1.code} P1` : undefined,
        });
      } else {
        setLiveSummary(null);
      }
    };

    const fetchLatest = (bypassCache = false) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (!bypassCache) {
        try {
          const cachedRaw = sessionStorage.getItem(BANNER_CACHE_KEY);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw);
            if (cached?.data && cached.expiresAt > Date.now()) {
              applyData(cached.data);
              const cachedLive = Boolean(cached.data?.liveGP || cached.data?.liveRaceSummary?.isLive);
              schedulePoll(cachedLive ? 20000 : 60000);
              return;
            }
          }
        } catch {}
      }

      fetch("/api/f1/weekend?slim=1")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          applyData(data);
          const isLive = Boolean(data.liveGP || data.liveRaceSummary?.isLive);
          try {
            const ttlMs = isLive ? 20 * 1000 : 60 * 1000;
            sessionStorage.setItem(
              BANNER_CACHE_KEY,
              JSON.stringify({ data, expiresAt: Date.now() + ttlMs })
            );
          } catch {}
          schedulePoll(isLive ? 20000 : 60000);
        })
        .catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") fetchLatest(true);
    };

    fetchLatest(false);
    schedulePoll(60000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const isLiveNow = focusGP?.status === "live" || Boolean(liveSummary?.isLive);

  return (
    <aside
      aria-label="Latest Grand Prix & Pro Analytics Bar"
      className="relative z-40 w-full max-w-full overflow-x-hidden bg-gradient-to-r from-red-950/95 via-carbon-900 to-zinc-950 border-b border-racing-red/35 px-3 py-2 text-xs"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-3 font-mono min-w-0">
        {/* Left: Latest / Live Race quick jump */}
        {focusGP ? (
          <Link
            href={`/races/${focusGP.round}`}
            prefetch={false}
            className="flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-full group hover:opacity-95 transition-opacity"
          >
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                isLiveNow
                  ? "bg-red-600 text-white animate-pulse"
                  : focusGP.status === "completed"
                  ? "bg-zinc-800 text-amber-300 border border-zinc-700"
                  : "bg-zinc-800 text-racing-cyan border border-zinc-700"
              }`}
            >
              {isLiveNow ? (
                <>
                  <Radio className="w-3 h-3" />
                  LIVE R{focusGP.round}
                </>
              ) : focusGP.status === "completed" ? (
                <>
                  <Flag className="w-3 h-3" />
                  LATEST R{focusGP.round}
                </>
              ) : (
                <>
                  <Flag className="w-3 h-3" />
                  NEXT R{focusGP.round}
                </>
              )}
            </span>

            <span className="text-white font-bold truncate text-[11px] sm:text-xs group-hover:text-racing-red transition-colors">
              {focusGP.name}
            </span>

            <span className="hidden md:inline text-zinc-400 text-[11px] shrink-0">
              {liveSummary?.isLive
                ? `• ${liveSummary.sessionName} Lap ${liveSummary.currentLap}/${liveSummary.totalLaps}${
                    liveSummary.topLeader ? ` (${liveSummary.topLeader})` : ""
                  }`
                : focusGP.result?.winner
                ? `• Winner: ${focusGP.result.winner}`
                : `• ${focusGP.circuitName} (${focusGP.date})`}
            </span>

            <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] text-amber-400 font-semibold group-hover:underline shrink-0">
              Race Hub <ArrowRight className="w-3 h-3" />
            </span>
          </Link>
        ) : (
          <Link href="/races" className="text-white font-bold text-xs hover:text-racing-red">
            {SEASON_YEAR} F1 Championship Hub →
          </Link>
        )}

        {/* Right: Pro Advanced Analytics Callout & Upgrade CTA */}
        <div className="flex items-center gap-2 shrink-0 ml-auto max-w-full">
          {!isPro && (
            <span className="hidden lg:inline text-[11px] text-zinc-200">
              {SEASON_YEAR} Pro Pass: 60fps Map • 350kW Overtake • Tyre Cliffs • AI Odds{" "}
              <strong className="text-amber-300">$9.99/mo</strong>
            </span>
          )}

          <Link
            href={isPro ? "/pro/live-timing" : "/pricing"}
            prefetch={false}
            className="pro-cta-sheen inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded bg-racing-red hover:bg-red-600 text-white font-bold text-[10px] sm:text-[11px] uppercase tracking-wider transition-all shadow-sm shadow-racing-red/40 hover:scale-[1.02] max-w-full"
          >
            <Zap className="w-3 h-3 fill-white shrink-0" />
            <span>
              {isPro
                ? "Open Live Pro Suite"
                : isLiveNow
                ? "Watch Live Pro Tracker"
                : `Get ${SEASON_YEAR} Pro • $9.99`}
            </span>
            <ArrowRight className="w-3 h-3 shrink-0" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
