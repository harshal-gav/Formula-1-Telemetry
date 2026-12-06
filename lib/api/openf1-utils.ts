export function formatLapTimeSec(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "--:--.---";
  const mins = Math.floor(seconds / 60);
  const remSec = (seconds % 60).toFixed(3);
  return `${mins}:${remSec.padStart(6, "0")}`;
}
