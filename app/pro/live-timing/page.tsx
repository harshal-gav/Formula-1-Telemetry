"use client";

import dynamic from "next/dynamic";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/layout/pro-badge";
import { Radio } from "lucide-react";

const LiveTimingConsoleDynamic = dynamic(
  () => import("@/components/pro/live-timing-console").then((m) => m.LiveTimingConsole),
  {
    loading: () => (
      <div className="w-full h-[680px] rounded-2xl border border-zinc-800 bg-carbon-900/60 p-6 flex items-center justify-center animate-pulse">
        <span className="text-xs font-mono text-zinc-400">
          Initializing Pitwall Live Timing &amp; Track Telemetry Console...
        </span>
      </div>
    ),
    ssr: false,
  }
);

export default function LiveTimingProPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Badge variant="racing" className="text-xs">PITWALL LIVE CONSOLE</Badge>
          <ProBadge />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight uppercase flex items-center gap-2.5">
          <Radio className="w-6 h-6 text-racing-red" />
          Live Timing, Track Map &amp; Mini-Sector Console
        </h1>
        <p className="text-xs text-zinc-400">
          Real-time timing tower with purple/green/yellow mini-sectors, interactive GPS track map, FIA race control, driver team radio, and live head-to-head ECU telemetry.
        </p>
      </div>

      <LiveTimingConsoleDynamic />
    </div>
  );
}
