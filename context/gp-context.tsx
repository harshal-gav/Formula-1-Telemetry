"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from "react";
import {
  GrandPrixCircuit,
  getDynamicGrandPrixList,
  findFocusGrandPrix,
} from "@/lib/grand-prix";

interface GPContextType {
  selectedGP: GrandPrixCircuit;
  setSelectedGPId: (id: string) => void;
  allGPs: GrandPrixCircuit[];
}

const initialGPs = getDynamicGrandPrixList().filter((gp) => gp.round > 0);
const defaultInitialGP = findFocusGrandPrix(initialGPs);

const GPContext = createContext<GPContextType>({
  selectedGP: defaultInitialGP,
  setSelectedGPId: () => {},
  allGPs: initialGPs,
});

export function GPProvider({ children }: { children: ReactNode }) {
  const [allGPs, setAllGPs] = useState<GrandPrixCircuit[]>(initialGPs);
  const [selectedGPId, setSelectedGPIdState] = useState<string>(defaultInitialGP.id);
  const hasSavedSelectionRef = useRef(false);

  useEffect(() => {
    // Re-evaluate dynamic 2027 championship statuses on mount in browser
    const dynamic = getDynamicGrandPrixList().filter((gp) => gp.round > 0);
    setAllGPs(dynamic);

    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("f1_selected_gp") || localStorage.getItem("apex_selected_gp");
      if (saved && dynamic.some((gp) => gp.id === saved)) {
        hasSavedSelectionRef.current = true;
        setSelectedGPIdState(saved);
      } else {
        if (saved) localStorage.removeItem("f1_selected_gp");
        const latest = findFocusGrandPrix(dynamic);
        if (latest) setSelectedGPIdState(latest.id);
      }
    }

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let currentIntervalMs = 60000;

    const schedulePoll = (intervalMs: number) => {
      if (pollTimer && currentIntervalMs === intervalMs) return;
      if (pollTimer) clearInterval(pollTimer);
      currentIntervalMs = intervalMs;
      pollTimer = setInterval(() => void syncFromWeekendApi(), intervalMs);
    };

    const syncFromWeekendApi = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/f1/weekend");
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data?.races) || data.races.length === 0) return;
        const liveList = (data.races as GrandPrixCircuit[]).filter((gp) => gp.round > 0);
        if (liveList.length === 0) return;
        setAllGPs(liveList);

        if (!hasSavedSelectionRef.current) {
          const focus = findFocusGrandPrix(liveList);
          if (focus) setSelectedGPIdState(focus.id);
        }

        schedulePoll(liveList.some((g) => g.status === "live") ? 30000 : 60000);
      } catch {
        // Keep local dynamic list if weekend sync temporarily fails
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void syncFromWeekendApi();
    };

    void syncFromWeekendApi();
    schedulePoll(60000);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const setSelectedGPId = (id: string) => {
    hasSavedSelectionRef.current = true;
    setSelectedGPIdState(id);
    if (typeof window !== "undefined") {
      localStorage.setItem("f1_selected_gp", id);
    }
  };

  const selectedGP = allGPs.find((gp) => gp.id === selectedGPId) || allGPs[0];

  return (
    <GPContext.Provider
      value={{
        selectedGP,
        setSelectedGPId,
        allGPs,
      }}
    >
      {children}
    </GPContext.Provider>
  );
}

export function useGP() {
  return useContext(GPContext);
}
