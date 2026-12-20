export const SEASON_YEAR = 2027;
export const PREVIOUS_SEASON_YEAR = 2026;
export const SEASON_TOTAL_ROUNDS = 24;
export const SEASON_DRIVER_COUNT = 22;
export const SEASON_CONSTRUCTOR_COUNT = 11;
export const SEASON_SPRINT_ROUNDS = 10;
export const SEASON_OPENING_DATE = "2027-03-14";
export const SEASON_TESTING_WINDOW = "February 24–27, 2027";
export const SEASON_TESTING_VENUE = "Bahrain International Circuit (Sakhir)";

export function hasSeasonPointsStarted(
  drivers: Array<{ seasonPoints?: number }>
): boolean {
  return drivers.some((d) => (d.seasonPoints || 0) > 0);
}
