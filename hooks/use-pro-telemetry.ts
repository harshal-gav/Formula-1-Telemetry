"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ProLiveTimingPayload,
  ProSessionPayload,
  ProTracePayload,
} from "@/lib/api/telemetry-types";

export function useProSession(
  gpId: string,
  round?: number,
  sessionType = "auto",
  includeJolpica = false
) {
  return useQuery<ProSessionPayload>({
    queryKey: ["pro", "session", gpId, round ?? 0, sessionType, includeJolpica],
    queryFn: async () => {
      const params = new URLSearchParams({
        gpId,
        sessionType,
      });
      if (round !== undefined) {
        params.set("round", String(round));
      }
      if (includeJolpica) {
        params.set("includeJolpica", "1");
      }
      const res = await fetch(`/api/telemetry/session?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Session telemetry error (${res.status})`);
      }
      return res.json();
    },
    staleTime: (query) => (query.state.data?.session?.isLive ? 1000 * 12 : 1000 * 60 * 2),
    gcTime: 1000 * 60 * 60,
    refetchInterval: (query) => (query.state.data?.session?.isLive ? 15000 : 60000),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

export function useProTelemetryTrace(params: {
  gpId: string;
  sessionType?: string;
  sessionKey?: number;
  driver1?: number;
  driver2?: number;
  lap1?: number;
  lap2?: number;
  enabled?: boolean;
  isLive?: boolean;
}) {
  return useQuery<ProTracePayload>({
    queryKey: [
      "pro",
      "trace",
      params.gpId,
      params.sessionType || "auto",
      params.sessionKey ?? 0,
      params.driver1 ?? 0,
      params.driver2 ?? 0,
      params.lap1 ?? 0,
      params.lap2 ?? 0,
    ],
    queryFn: async () => {
      const sp = new URLSearchParams({
        gpId: params.gpId,
        sessionType: params.sessionType || "auto",
      });
      if (params.sessionKey) sp.set("sessionKey", String(params.sessionKey));
      if (params.driver1) sp.set("driver1", String(params.driver1));
      if (params.driver2) sp.set("driver2", String(params.driver2));
      if (params.lap1) sp.set("lap1", String(params.lap1));
      if (params.lap2) sp.set("lap2", String(params.lap2));

      const res = await fetch(`/api/telemetry/trace?${sp.toString()}`);
      if (!res.ok) {
        throw new Error(`Telemetry trace error (${res.status})`);
      }
      return res.json();
    },
    enabled: params.enabled !== false,
    staleTime: params.isLive ? 1000 * 12 : 1000 * 60 * 2,
    gcTime: 1000 * 60 * 60,
    refetchInterval: params.isLive ? 15000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: Boolean(params.isLive),
    retry: 1,
  });
}

export function useProLiveTiming(
  gpId: string,
  round?: number,
  sessionType = "auto",
  livePolling = false,
  sseConnected = false
) {
  return useQuery<ProLiveTimingPayload>({
    queryKey: ["pro", "live", gpId, round ?? 0, sessionType],
    queryFn: async () => {
      const params = new URLSearchParams({
        gpId,
        sessionType,
      });
      if (round !== undefined) {
        params.set("round", String(round));
      }
      const res = await fetch(`/api/telemetry/live?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Live timing error (${res.status})`);
      }
      return res.json();
    },
    staleTime: livePolling ? 1000 * 3 : 1000 * 60 * 2,
    gcTime: 1000 * 60 * 60,
    refetchInterval: livePolling ? (sseConnected ? false : 30000) : 60000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/**
 * Helper to ensure two drivers from the same constructor get visually distinct chart stroke colors.
 */
export function resolvePairColors(color1: string, color2: string): [string, string] {
  const c1 = color1 || "#F47600";
  const c2 = color2 || "#00D7B6";
  if (c1.toUpperCase() === c2.toUpperCase()) {
    return [c1, c1.toUpperCase() === "#FFFFFF" ? "#38BDF8" : "#F8FAFC"];
  }
  return [c1, c2];
}
