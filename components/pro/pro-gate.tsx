"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/layout/pro-badge";
import {
  Zap,
  ShieldCheck,
  Lock,
  ArrowRight,
  Sparkles,
  Activity,
  Layers,
  BarChart2,
  Loader2,
  Tv,
  Radio,
  CheckCircle2,
} from "lucide-react";
import { PRO_SUITE_FEATURES } from "@/lib/pro-features";
import { useProCheckout } from "@/hooks/use-pro-checkout";
import { SEASON_SPRINT_ROUNDS, SEASON_TOTAL_ROUNDS, SEASON_YEAR } from "@/lib/season";

const PRO_GATE_ICONS: Record<string, typeof Activity> = {
  "live-timing": Tv,
  telemetry: Activity,
  laps: BarChart2,
  strategy: Layers,
  replay: Radio,
  predictor: Sparkles,
};

const ROUTE_COPY: Record<string, { headline: string; hook: string }> = {
  "/pro/live-timing": {
    headline: `Unlock the ${SEASON_YEAR} Pitwall Live Timing & 60fps Track Map`,
    hook: "See 22 live car positions moving at 60fps, purple/green/yellow mini-sectors across all 24 circuits, Race Control flags, and live driver radio.",
  },
  "/pro/telemetry": {
    headline: `Unlock Dual-Car ${SEASON_YEAR} ECU & Active Aero Traces`,
    hook: "Overlay any two drivers meter-by-meter across Speed, Throttle, Brake Pressure, X-Mode wing drag swaps, and 350kW Overtake Mode boosts.",
  },
  "/pro/strategy": {
    headline: `Unlock Live ${SEASON_YEAR} Tyre Strategy & Undercut Modeling`,
    hook: "Predict pit stop windows before TV commentators react — track Soft/Medium/Hard degradation cliffs in seconds/lap.",
  },
  "/pro/laps": {
    headline: `Unlock ${SEASON_YEAR} Stint Pace & Outlier-Filtered Lap Charts`,
    hook: "Inspect clean racing pace medians with pit/VSC distortions stripped out so you can spot true Sunday race pace.",
  },
  "/pro/replay": {
    headline: `Unlock Interactive 1x/2x/4x ${SEASON_YEAR} Session Replay`,
    hook: "Scrub every lap of all 24 Grands Prix and 10 Sprint weekends to dissect overtakes, intervals, and Safety Car restarts.",
  },
  "/pro/predictor": {
    headline: `Unlock the ${SEASON_YEAR} Monte Carlo Race Outcome Predictor`,
    hook: "Run grid-calibrated Win, Podium, and Top-10 probability forecasts tuned for each 2027 circuit's Safety Car and overtake profile.",
  },
};

interface ProGateProps {
  children: ReactNode;
  title?: string;
  description?: string;
  previewTitle?: string;
  previewSummary?: string;
}

export function ProGate({
  children,
  title,
  description,
  previewTitle = `Sample ${SEASON_YEAR} Telemetry Benchmark: Bahrain GP (Sakhir) Turn 1–4`,
  previewSummary = `${SEASON_YEAR} active aero & 58/42 hybrid preview comparing Andrea Kimi Antonelli (#12 Mercedes) and Max Verstappen (#3 Red Bull Racing). Braking decelerates from 324 km/h to 82 km/h over 112m (-4.9G peak), before Z-Mode high downforce transition and 300kW+ electric traction on corner exit.`,
}: ProGateProps) {
  const pathname = usePathname();
  const { user, authLoading, isPro, subLoading, isSubmitting, startCheckout } = useProCheckout();

  if (authLoading || (user && subLoading)) {
    return (
      <div className="w-full rounded-2xl border border-zinc-800 bg-carbon-900/90 p-8 space-y-4 animate-pulse">
        <div className="h-6 w-48 bg-zinc-800 rounded" />
        <div className="h-80 w-full bg-zinc-950/60 rounded-xl border border-zinc-800/60 flex items-center justify-center">
          <span className="text-xs font-mono text-zinc-400 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-racing-red" />
            Verifying Pro membership...
          </span>
        </div>
      </div>
    );
  }

  if (isPro) {
    return <>{children}</>;
  }

  const routeCopy = pathname ? ROUTE_COPY[pathname] : undefined;
  const resolvedTitle = title || routeCopy?.headline || `Unlock the ${SEASON_YEAR} F1 Pro Telemetry Suite`;
  const resolvedDescription =
    description ||
    routeCopy?.hook ||
    `Access all 6 pitwall tools across all ${SEASON_TOTAL_ROUNDS} Grands Prix and ${SEASON_SPRINT_ROUNDS} Sprints for $9.99/mo.`;

  return (
    <div className="w-full space-y-8">
      {/* 1. High-Converting 2027 Pro Upgrade Paywall Card */}
      <div className="relative w-full rounded-2xl overflow-hidden border border-racing-red/50 bg-carbon-900/95 p-4 sm:p-6 md:p-10 text-center pro-card-glow">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-64 sm:w-96 max-w-full h-64 sm:h-96 bg-racing-red/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-4xl mx-auto space-y-6">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-racing-red/15 border border-racing-red/40 text-[11px] sm:text-xs font-mono text-white max-w-full">
            <Lock className="w-3.5 h-3.5 text-racing-red shrink-0" />
            <span>{SEASON_YEAR} SEASON PRO PASS • ALL 6 PITWALL TOOLS INCLUDED</span>
          </div>

          <div className="space-y-2.5 max-w-2xl mx-auto">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight break-words">
                {resolvedTitle}
              </h2>
              <ProBadge />
            </div>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{resolvedDescription}</p>
          </div>

          {/* Complete 6-Tool Pro Suite Value Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-left py-2">
            {PRO_SUITE_FEATURES.map((feat) => {
              const Icon = PRO_GATE_ICONS[feat.id] || Activity;
              const isCurrentTool = pathname === feat.href;
              return (
                <div
                  key={feat.id}
                  className={`p-3.5 rounded-xl bg-carbon-950/90 border space-y-1.5 ${
                    isCurrentTool ? "border-racing-red/60" : "border-zinc-800/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 shrink-0 ${feat.accentColor}`} />
                      <span className="text-xs font-bold text-zinc-100">{feat.shortTitle}</span>
                    </div>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </div>
                  <p className="text-[11px] font-mono text-zinc-400 leading-snug">
                    {feat.benefits.join(" • ")}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Value framing & Guarantee */}
          <div className="max-w-2xl mx-auto rounded-xl bg-carbon-950/90 border border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-zinc-300">
            <span className="text-amber-300 font-bold">$9.99/mo (~$0.42 per race)</span>
            <span>•</span>
            <span>{SEASON_TOTAL_ROUNDS} Grands Prix + {SEASON_SPRINT_ROUNDS} Sprints</span>
            <span>•</span>
            <span className="text-emerald-400">Instant Access • Zero Lock-In</span>
          </div>

          {/* Pricing CTA */}
          <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              onClick={() => void startCheckout()}
              disabled={isSubmitting}
              variant="racing"
              size="lg"
              className="pro-cta-sheen w-full sm:w-auto font-bold tracking-wide shadow-lg shadow-racing-red/30 gap-2 cursor-pointer text-xs sm:text-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Opening Direct Payment...</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 fill-white" />
                  <span>Unlock {SEASON_YEAR} Pro Now ($9.99/mo)</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>

            {!user && (
              <Link href={`/login?redirect=${encodeURIComponent(pathname || "/pro")}`} className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto text-xs">
                  Existing subscriber? Sign In
                </Button>
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-zinc-400 pt-1 font-mono">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              256-Bit SSL Encrypted
            </span>
            <span>•</span>
            <span>Apple Pay / Google Pay / Card</span>
            <span>•</span>
            <span>Cancel anytime in 1 click</span>
          </div>
        </div>
      </div>

      {/* 2. CRAWLABLE FREE PREVIEW */}
      <section aria-label="Free Telemetry Preview" className="space-y-4 rounded-2xl border border-zinc-800/80 bg-carbon-900/60 p-4 sm:p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
          <div className="space-y-1 min-w-0">
            <Badge variant="outline" className="text-xs font-mono">FREE {SEASON_YEAR} TELEMETRY SAMPLE</Badge>
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-racing-cyan shrink-0" />
              <span className="min-w-0 break-words">{previewTitle}</span>
            </h3>
          </div>
          <span className="text-xs font-mono text-zinc-500 shrink-0">PREVIEW DATA</span>
        </div>

        <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
          {previewSummary}
        </p>

        {/* Sample Telemetry Visual SVG */}
        <div className="w-full min-h-48 sm:h-64 rounded-xl bg-carbon-950 border border-zinc-800/80 p-3 sm:p-4 relative overflow-hidden flex flex-col justify-between gap-2">
          <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] font-mono text-zinc-500">
            <span>Speed Channel (km/h) vs Distance (m)</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1 text-racing-cyan font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-racing-cyan inline-block" /> Antonelli (#12)
              </span>
              <span className="flex items-center gap-1 text-blue-400 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block" /> Verstappen (#3)
              </span>
            </div>
          </div>

          <div className="w-full h-32 sm:h-44 relative">
            <svg
              className="w-full h-full"
              viewBox="0 0 800 200"
              preserveAspectRatio="none"
              aria-label="Sample 2027 telemetry speed curve graph comparison"
            >
              <line x1="0" y1="40" x2="800" y2="40" stroke="#1f2433" strokeDasharray="3 3" />
              <line x1="0" y1="90" x2="800" y2="90" stroke="#1f2433" strokeDasharray="3 3" />
              <line x1="0" y1="140" x2="800" y2="140" stroke="#1f2433" strokeDasharray="3 3" />

              <path
                d="M 0 50 Q 150 40, 220 180 T 360 80 T 520 150 T 680 45 T 800 60"
                fill="none"
                stroke="#27F4D2"
                strokeWidth="2.5"
              />
              <path
                d="M 0 55 Q 160 42, 235 175 T 375 75 T 530 145 T 695 40 T 800 65"
                fill="none"
                stroke="#3671C6"
                strokeWidth="2.5"
                strokeDasharray="4 2"
              />
            </svg>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-between items-center gap-1.5 text-[10px] font-mono text-zinc-500 border-t border-zinc-900 pt-2">
            <span>0m (X-Mode Straight)</span>
            <span>300m (Turn 1 Apex: 82 km/h)</span>
            <span>600m (350kW Overtake Exit)</span>
            <span>900m (Turn 4 Braking)</span>
          </div>
        </div>

        {/* Accessible Preview Data Table */}
        <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-carbon-950">
          <table className="w-full min-w-[460px] text-left font-mono text-xs">
            <caption className="sr-only">Free {SEASON_YEAR} Telemetry Trace Comparison Data Preview</caption>
            <thead className="bg-zinc-900 text-zinc-400 text-[11px] border-b border-zinc-800">
              <tr>
                <th scope="col" className="p-2.5">Track Distance</th>
                <th scope="col" className="p-2.5">Antonelli (#12)</th>
                <th scope="col" className="p-2.5">Verstappen (#3)</th>
                <th scope="col" className="p-2.5">Telemetry Sector Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-zinc-300 text-[11px]">
              <tr>
                <td className="p-2.5">0m - 150m (X-Mode Straight)</td>
                <td className="p-2.5">324.5 km/h (350kW Deploy)</td>
                <td className="p-2.5">323.2 km/h (300kW Deploy)</td>
                <td className="p-2.5 text-emerald-400">+1.3 km/h Antonelli straightline advantage</td>
              </tr>
              <tr>
                <td className="p-2.5">220m (Turn 1 Braking Point)</td>
                <td className="p-2.5">100% Brake (-4.9G)</td>
                <td className="p-2.5">100% Brake (-4.8G)</td>
                <td className="p-2.5 text-zinc-400">Verstappen brakes 6m later</td>
              </tr>
              <tr>
                <td className="p-2.5">280m (Turn 1 Z-Mode Apex)</td>
                <td className="p-2.5">82.4 km/h (Gear 3)</td>
                <td className="p-2.5">84.1 km/h (Gear 3)</td>
                <td className="p-2.5 text-blue-400">+1.7 km/h Verstappen apex advantage</td>
              </tr>
              <tr>
                <td className="p-2.5">450m (Turn 2-3 Exit)</td>
                <td className="p-2.5">214.0 km/h (Gear 6)</td>
                <td className="p-2.5">211.5 km/h (Gear 6)</td>
                <td className="p-2.5 text-emerald-400">+2.5 km/h Antonelli exit traction</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
