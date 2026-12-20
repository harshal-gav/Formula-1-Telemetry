"use client";

import Link from "next/link";
import {
  Zap,
  ShieldCheck,
  ArrowRight,
  Activity,
  Layers,
  Radio,
  Tv,
  BarChart2,
  Sparkles,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { ProBadge } from "@/components/layout/pro-badge";
import { Button } from "@/components/ui/button";
import { useProCheckout } from "@/hooks/use-pro-checkout";
import { PRO_SUITE_FEATURES } from "@/lib/pro-features";
import { SEASON_SPRINT_ROUNDS, SEASON_TOTAL_ROUNDS, SEASON_YEAR } from "@/lib/season";

const FEATURE_ICONS: Record<string, typeof Activity> = {
  "live-timing": Tv,
  telemetry: Activity,
  laps: BarChart2,
  strategy: Layers,
  replay: Radio,
  predictor: Sparkles,
};

interface ProMarketingCardProps {
  title?: string;
  subtitle?: string;
  contextTag?: string;
  compact?: boolean;
  className?: string;
}

export function ProMarketingCard({
  title = `Unlock All 6 ${SEASON_YEAR} Pitwall Pro Tools`,
  subtitle = `Track 58/42 power unit deployment, 350kW Overtake overrides, X-Mode active aero, 60fps GPS maps, tyre cliffs & AI podium odds across all ${SEASON_TOTAL_ROUNDS} Grands Prix + ${SEASON_SPRINT_ROUNDS} Sprints for $9.99/mo.`,
  contextTag = `${SEASON_YEAR} SEASON PRO PASS`,
  compact = false,
  className = "",
}: ProMarketingCardProps) {
  const { isPro, isSubmitting, startCheckout } = useProCheckout();

  if (isPro) {
    return null;
  }

  if (compact) {
    return (
      <div
        className={`rounded-xl border border-racing-red/50 bg-gradient-to-r from-carbon-900 via-zinc-950 to-carbon-900 p-4 sm:p-5 space-y-3 pro-card-glow ${className}`}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-racing-red/20 border border-racing-red/40 flex items-center justify-center text-racing-red shrink-0">
              <Zap className="w-4 h-4 fill-racing-red" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-white tracking-tight">{title}</h4>
                <ProBadge />
              </div>
              <p className="text-xs text-zinc-400">{subtitle}</p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-1 shrink-0 w-full sm:w-auto">
            <Button
              onClick={() => void startCheckout()}
              disabled={isSubmitting}
              variant="racing"
              size="sm"
              className="pro-cta-sheen w-full sm:w-auto text-xs font-bold gap-1.5 shadow-md shadow-racing-red/30 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Opening Payment...</span>
                </>
              ) : (
                <>
                  <span>Unlock Pro ($9.99/mo)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </Button>
            <span className="text-[10px] font-mono text-zinc-400 text-center sm:text-right">
              Instant access • Cancel anytime in 1 click
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-zinc-800/70">
          {PRO_SUITE_FEATURES.map((feat) => (
            <Link
              key={feat.id}
              href={feat.href}
              prefetch={false}
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-racing-red/50 hover:text-white transition-colors"
            >
              {feat.shortTitle}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-racing-red/50 bg-gradient-to-b from-carbon-900 via-zinc-950 to-carbon-900 p-4 sm:p-8 pro-card-glow ${className}`}
    >
      {/* Background ambient glow */}
      <div className="absolute top-0 right-0 w-48 sm:w-72 max-w-full h-48 sm:h-72 bg-racing-red/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-40 sm:w-56 max-w-full h-40 sm:h-56 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-racing-red/15 border border-racing-red/40 text-[11px] font-mono text-white font-semibold max-w-full">
            <Zap className="w-3 h-3 text-racing-red fill-racing-red shrink-0" />
            <span>{contextTag}</span>
          </div>
          <span className="text-[11px] sm:text-xs font-mono text-amber-300 font-bold bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full max-w-full break-words">
            $9.99/MO • ALL {SEASON_TOTAL_ROUNDS} RACES + {SEASON_SPRINT_ROUNDS} SPRINTS
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">{title}</h3>
            <ProBadge />
          </div>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">{subtitle}</p>
        </div>

        {/* All 6 Pro Tools Showcase */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {PRO_SUITE_FEATURES.map((feat) => {
            const Icon = FEATURE_ICONS[feat.id] || Activity;
            return (
              <Link
                key={feat.id}
                href={feat.href}
                prefetch={false}
                className="group p-3.5 rounded-xl bg-carbon-950/90 border border-zinc-800/80 hover:border-racing-red/50 transition-all space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${feat.accentColor}`} />
                    <span className="text-xs font-bold text-white group-hover:text-racing-red transition-colors truncate">
                      {feat.shortTitle}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-amber-400 font-bold uppercase shrink-0">
                    INCLUDED
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
                  {feat.tagline}
                </p>
              </Link>
            );
          })}
        </div>

        {/* Price anchor & conversion guarantees */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-mono text-zinc-300 bg-carbon-950/80 border border-zinc-800/80 rounded-xl px-4 py-3">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Less than $0.42 per {SEASON_YEAR} Grand Prix</span>
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Instant Access to All 6 Tools</span>
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Cancel anytime in 1 click</span>
          </span>
        </div>

        <div className="pt-1 flex flex-col sm:flex-row items-center gap-3">
          <Button
            onClick={() => void startCheckout()}
            disabled={isSubmitting}
            variant="racing"
            size="lg"
            className="pro-cta-sheen w-full sm:w-auto text-xs sm:text-sm font-bold gap-2 shadow-lg shadow-racing-red/30 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Redirecting to Instant Checkout...</span>
              </>
            ) : (
              <>
                <span>Unlock {SEASON_YEAR} Pro Pass ($9.99/mo)</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>

          <Link href="/pricing" prefetch={false} className="w-full sm:w-auto">
            <Button variant="outline" size="lg" className="w-full sm:w-auto text-xs">
              Compare Free vs Pro
            </Button>
          </Link>

          <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 sm:ml-auto">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Apple Pay • Google Pay • Card</span>
          </div>
        </div>
      </div>
    </div>
  );
}
