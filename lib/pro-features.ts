export interface ProSuiteFeature {
  id: string;
  title: string;
  shortTitle: string;
  href: string;
  badge: string;
  tagline: string;
  benefits: string[];
  accentColor: string;
}

export const PRO_SUITE_FEATURES: ProSuiteFeature[] = [
  {
    id: "live-timing",
    title: "Pitwall Live Timing & 60fps Circuit Tracker",
    shortTitle: "Live Timing & Track Map",
    href: "/pro/live-timing",
    badge: "REAL-TIME SSE STREAM",
    tagline:
      "Sub-second live FIA timing tower paired with a 60fps GPS track map, 24 mini-sectors per lap, Race Control & Driver Team Radio.",
    benefits: ["60fps GPS car dots", "24 mini-sectors (P/G/Y)", "Live Race Control & Radio MP3s"],
    accentColor: "text-racing-red",
  },
  {
    id: "telemetry",
    title: "Dual-Car Telemetry Trace Overlay",
    shortTitle: "Telemetry Trace",
    href: "/pro/telemetry",
    badge: "ECU CHANNELS",
    tagline:
      "Compare any two drivers distance-for-distance across Speed, Throttle %, Brake Pressure, Gear selection, RPM, and DRS.",
    benefits: ["Distance-synced overlays", "Braking point delta (-4.9G)", "Corner exit & speed traps"],
    accentColor: "text-racing-cyan",
  },
  {
    id: "laps",
    title: "Lap-by-Lap Pace & Distribution",
    shortTitle: "Lap Charts",
    href: "/pro/laps",
    badge: "PACE EVOLUTION",
    tagline:
      "Analyze stint pace evolution, clean-lap medians with automatic pit/VSC outlier filtering, and sector progression.",
    benefits: ["Outlier-filtered medians", "Multi-driver pace comparison", "Sector timing splits"],
    accentColor: "text-emerald-400",
  },
  {
    id: "strategy",
    title: "Tyre Strategy & Degradation Simulator",
    shortTitle: "Tyre Strategy",
    href: "/pro/strategy",
    badge: "UNDERCUT MODEL",
    tagline:
      "Track live tyre compound ages (Soft/Medium/Hard), calculate thermal degradation slopes (s/lap), and forecast undercut pit windows.",
    benefits: ["Compound stint bars", "Degradation slope (s/lap)", "Optimal pit window alerts"],
    accentColor: "text-amber-400",
  },
  {
    id: "replay",
    title: "Interactive Session Replay Tower",
    shortTitle: "Session Replay",
    href: "/pro/replay",
    badge: "1X / 2X / 4X SCRUBBER",
    tagline:
      "Step through every race or qualifying lap from Lap 1 to chequered flag to study overtakes, gaps, and pit cycles.",
    benefits: ["Lap-by-lap position order", "Playback speeds up to 4x", "Interval & pit delta history"],
    accentColor: "text-purple-400",
  },
  {
    id: "predictor",
    title: "AI Grand Prix Outcome Predictor",
    shortTitle: "Race Predictor",
    href: "/pro/predictor",
    badge: "MONTE CARLO ENGINE",
    tagline:
      "Circuit-calibrated Win, Podium & Top-10 probability forecasts built on real Qualifying grids and Safety Car history.",
    benefits: ["Quali-grid calibrated odds", "Track overtaking factors", "Win & Podium % matrix"],
    accentColor: "text-sky-400",
  },
];
