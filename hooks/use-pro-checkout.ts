"use client";

import { useCallback, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/use-subscription";
import { dodo } from "@/lib/dodo/client";

/**
 * Shared Pro checkout hook that unifies authentication gating and Dodo Payments launch
 * across all upgrade CTAs so logged-out visitors continue straight into checkout after login.
 */
export function useProCheckout() {
  const { user, loading: authLoading } = useAuth();
  const { isPro, loading: subLoading } = useSubscription();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const startCheckout = useCallback(
    async (loggedOutRedirect = "/pricing?checkout=1") => {
      if (!user) {
        window.location.href = `/login?redirect=${encodeURIComponent(loggedOutRedirect)}`;
        return;
      }

      if (isPro) {
        window.location.href = "/pro/live-timing";
        return;
      }

      try {
        setIsSubmitting(true);
        await dodo.redirectToCheckout({
          uid: user.uid,
          email: user.email || "",
          name: user.displayName || "",
          returnUrl: `${window.location.origin}/account?payment=success`,
        });
      } catch (err) {
        console.error("Failed to launch Pro checkout:", err);
        setIsSubmitting(false);
      }
    },
    [user, isPro]
  );

  return {
    user,
    authLoading,
    isPro,
    subLoading,
    isSubmitting,
    startCheckout,
  };
}
