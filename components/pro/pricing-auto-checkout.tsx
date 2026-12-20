"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { useProCheckout } from "@/hooks/use-pro-checkout";

function AutoCheckoutInner() {
  const searchParams = useSearchParams();
  const { user, authLoading, isPro, subLoading, isSubmitting, startCheckout } = useProCheckout();
  const launchedRef = useRef(false);

  const wantsAutoCheckout = searchParams.get("checkout") === "1";

  useEffect(() => {
    if (!wantsAutoCheckout || authLoading || subLoading || !user || isPro || launchedRef.current) {
      return;
    }

    launchedRef.current = true;
    // Strip ?checkout=1 so pressing browser Back from checkout stays on /pricing cleanly
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/pricing");
    }
    void startCheckout();
  }, [wantsAutoCheckout, authLoading, subLoading, user, isPro, startCheckout]);

  if (!wantsAutoCheckout || isPro) return null;

  return (
    <div className="max-w-4xl mx-auto p-3.5 rounded-xl border border-racing-red/50 bg-carbon-900/95 flex items-center justify-between gap-3 text-xs font-mono shadow-lg">
      <div className="flex items-center gap-2 text-zinc-200">
        {isSubmitting || authLoading || subLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-racing-red shrink-0" />
        ) : (
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        <span>
          {user
            ? "Account verified — launching encrypted 2027 Pro checkout..."
            : "Sign in to complete your 2027 F1 Pro Analytics pass ($9.99/mo)."}
        </span>
      </div>
    </div>
  );
}

/**
 * Automatically continues to Dodo Payments checkout when returning from login with `?checkout=1`.
 */
export function PricingAutoCheckout() {
  return (
    <Suspense fallback={null}>
      <AutoCheckoutInner />
    </Suspense>
  );
}
