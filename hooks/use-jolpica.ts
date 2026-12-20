"use client";

import { useQuery } from "@tanstack/react-query";
import { jolpica } from "@/lib/api/jolpica";
import { SEASON_YEAR } from "@/lib/season";

const DEFAULT_SEASON = String(SEASON_YEAR);

export function useRaces(season: string = DEFAULT_SEASON) {
  return useQuery({
    queryKey: ["jolpica", "races", season],
    queryFn: () => jolpica.getRaces(season),
    staleTime: 1000 * 60 * 10,
    refetchInterval: 1000 * 60 * 10,
    refetchIntervalInBackground: false,
  });
}

export function useRaceResults(season: string = DEFAULT_SEASON, round: string = "last") {
  return useQuery({
    queryKey: ["jolpica", "results", season, round],
    queryFn: () => jolpica.getRaceResults(season, round),
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 2,
    refetchIntervalInBackground: false,
  });
}

export function useQualifying(season: string = DEFAULT_SEASON, round: string = "last") {
  return useQuery({
    queryKey: ["jolpica", "qualifying", season, round],
    queryFn: () => jolpica.getQualifyingResults(season, round),
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 2,
    refetchIntervalInBackground: false,
  });
}

export function useDriverStandings(season: string = DEFAULT_SEASON) {
  return useQuery({
    queryKey: ["jolpica", "driverStandings", season],
    queryFn: () => jolpica.getDriverStandings(season),
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 2,
    refetchIntervalInBackground: false,
  });
}

export function useConstructorStandings(season: string = DEFAULT_SEASON) {
  return useQuery({
    queryKey: ["jolpica", "constructorStandings", season],
    queryFn: () => jolpica.getConstructorStandings(season),
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 2,
    refetchIntervalInBackground: false,
  });
}

export function useDrivers(season: string = DEFAULT_SEASON) {
  return useQuery({
    queryKey: ["jolpica", "drivers", season],
    queryFn: () => jolpica.getDrivers(season),
    staleTime: 1000 * 60 * 15,
  });
}

export function usePitStops(season: string = DEFAULT_SEASON, round: string = "last") {
  return useQuery({
    queryKey: ["jolpica", "pitstops", season, round],
    queryFn: () => jolpica.getPitStops(season, round),
    staleTime: 1000 * 60 * 5,
  });
}

