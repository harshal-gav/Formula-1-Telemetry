"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import {
  GRAND_PRIX_LIST,
  GrandPrixCircuit,
  getDynamicGrandPrixList,
  findNextUpcomingGrandPrix,
  findLatestCompletedGrandPrix,
} from "@/lib/grand-prix";

interface GPContextType {
  selectedGP: GrandPrixCircuit;
  setSelectedGPId: (id: string) => void;
  allGPs: GrandPrixCircuit[];
}

const initialGPs = getDynamicGrandPrixList();
const defaultInitialGP =
  findNextUpcomingGrandPrix(initialGPs) ||
  findLatestCompletedGrandPrix(initialGPs) ||
  initialGPs[0];

const GPContext = createContext<GPContextType>({
  selectedGP: defaultInitialGP,
  setSelectedGPId: () => {},
  allGPs: initialGPs,
});

export function GPProvider({ children }: { children: ReactNode }) {
  const [allGPs, setAllGPs] = useState<GrandPrixCircuit[]>(initialGPs);
  const [selectedGPId, setSelectedGPIdState] = useState<string>(defaultInitialGP.id);

  useEffect(() => {
    // Re-evaluate dynamic statuses on mount in browser
    const dynamic = getDynamicGrandPrixList();
    setAllGPs(dynamic);

    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("f1_selected_gp") || localStorage.getItem("apex_selected_gp");
      if (saved && dynamic.some((gp) => gp.id === saved)) {
        setSelectedGPIdState(saved);
      }
    }
  }, []);

  const setSelectedGPId = (id: string) => {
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

