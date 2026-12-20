"use client";

import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProCheckout } from "@/hooks/use-pro-checkout";

export function SubscribeButton({
  className = "",
  size = "default",
  text = "Unlock 2027 Pro Pass ($9.99/mo)",
}: {
  className?: string;
  size?: "default" | "sm" | "lg";
  text?: string;
}) {
  const { isPro, isSubmitting, startCheckout } = useProCheckout();

  if (isPro) {
    return (
      <div className="w-full space-y-2">
        <Button disabled variant="outline" className="w-full text-xs border-emerald-500/50 text-emerald-400">
          Current Active Plan
        </Button>
        <Link href="/account" className="block text-center text-[11px] text-zinc-400 hover:text-white underline">
          Manage Subscription &amp; Billing
        </Link>
      </div>
    );
  }

  return (
    <Button
      onClick={() => void startCheckout()}
      disabled={isSubmitting}
      variant="racing"
      size={size}
      className={`pro-cta-sheen w-full font-bold gap-2 shadow-lg shadow-racing-red/30 cursor-pointer ${className}`}
    >
      {isSubmitting ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" />
          <span>Opening Direct Payment...</span>
        </>
      ) : (
        <>
          <span>{text}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </>
      )}
    </Button>
  );
}
