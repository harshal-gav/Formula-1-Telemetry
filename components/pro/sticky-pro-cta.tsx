"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Loader2, ShieldCheck, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProCheckout } from "@/hooks/use-pro-checkout";
import { SEASON_YEAR } from "@/lib/season";

const DISMISS_KEY = "f1_sticky_pro_dismissed_v1";

const HIDDEN_PREFIXES = ["/pro", "/pricing", "/account", "/login", "/signup"];

/**
 * Sticky bottom conversion bar shown to non-Pro visitors after scrolling free content pages.
 */
export function StickyProCta() {
  const pathname = usePathname();
  const { authLoading, isPro, isSubmitting, startCheckout } = useProCheckout();
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  const isSuppressedRoute = HIDDEN_PREFIXES.some((prefix) => pathname?.startsWith(prefix));

  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  useEffect(() => {
    if (isSuppressedRoute || isPro || dismissed) {
      setVisible(false);
      return;
    }

    const onScroll = () => {
      setVisible(window.scrollY > 260);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isSuppressedRoute, isPro, dismissed]);

  if (authLoading || isPro || isSuppressedRoute || dismissed || !visible) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  return (
    <div
      role="region"
      aria-label={`${SEASON_YEAR} Pro Membership Offer`}
      className="fixed bottom-2.5 inset-x-2.5 sm:bottom-3 sm:inset-x-3 z-40 pointer-events-none"
    >
      <div className="relative max-w-5xl mx-auto w-full pointer-events-auto rounded-2xl border border-racing-red/50 bg-carbon-950/95 backdrop-blur-md px-3.5 py-3 sm:px-4 pro-card-glow flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 overflow-hidden">
        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto min-w-0 pr-8 sm:pr-0">
          <div className="w-9 h-9 rounded-xl bg-racing-red/20 border border-racing-red/40 flex items-center justify-center text-racing-red shrink-0">
            <Zap className="w-4 h-4 fill-racing-red" />
          </div>
          <div className="flex-1 min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-extrabold text-white tracking-tight">
                {SEASON_YEAR} F1 Pro Telemetry Pass
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 whitespace-nowrap">
                $9.99/MO • ALL 6 TOOLS
              </span>
            </div>
            <p className="text-[11px] font-mono text-zinc-400 whitespace-normal break-words leading-snug sm:truncate">
              60fps Track Map • Dual-Car ECU Overlays • Tyre Strategy • AI Odds • Cancel Anytime
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <Button
            onClick={() => void startCheckout()}
            disabled={isSubmitting}
            variant="racing"
            size="sm"
            className="pro-cta-sheen flex-1 sm:flex-initial text-xs font-bold gap-1.5 px-3 sm:px-4 min-h-9 h-auto py-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Opening Checkout...</span>
              </>
            ) : (
              <>
                <span>Get Pro Pass — $9.99/mo</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </Button>
          <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 shrink-0 px-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Instant Access
          </span>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss Pro membership bar"
            className="absolute top-2.5 right-2.5 sm:static shrink-0 p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800/80 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
