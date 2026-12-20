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
    title: "2027 Pitwall Live Timing & 60fps Circuit Tracker",
    shortTitle: "Live Timing & Track Map",
    href: "/pro/live-timing",
    badge: "REAL-TIME SSE STREAM",
    tagline:
      "Sub-second 2027 FIA timing tower paired with a 60fps GPS circuit map, 24 mini-sectors per lap, Race Control & Driver Team Radio.",
    benefits: ["60fps GPS car dots (22 cars)", "24 mini-sectors (P/G/Y)", "Live Race Control & Radio MP3s"],
    accentColor: "text-racing-red",
  },
  {
    id: "telemetry",
    title: "Dual-Car 2027 ECU & Active Aero Trace",
    shortTitle: "Telemetry Trace",
    href: "/pro/telemetry",
    badge: "58/42 PU & ACTIVE AERO",
    tagline:
      "Overlay any two drivers distance-for-distance across Speed, Throttle %, Brake (-4.9G), Gear, RPM, X-Mode aero & 350kW Overtake zones.",
    benefits: ["Distance-synced overlays", "X-Mode & 350kW deploy zones", "Corner exit & speed traps"],
    accentColor: "text-racing-cyan",
  },
  {
    id: "laps",
    title: "Lap-by-Lap Pace & Stint Distribution",
    shortTitle: "Lap Charts",
    href: "/pro/laps",
    badge: "PACE EVOLUTION",
    tagline:
      "Analyze 2027 fuel-burn pace evolution, outlier-filtered clean-lap medians (removing VSC/SC/pit laps), and sector splits.",
    benefits: ["Outlier-filtered medians", "Multi-driver pace comparison", "Sector timing splits"],
    accentColor: "text-emerald-400",
  },
  {
    id: "strategy",
    title: "Tyre Strategy & Degradation Cliff Simulator",
    shortTitle: "Tyre Strategy",
    href: "/pro/strategy",
    badge: "UNDERCUT MODEL",
    tagline:
      "Monitor live compound ages (Soft/Medium/Hard), calculate thermal degradation slopes (s/lap), and forecast undercut pit windows.",
    benefits: ["Compound stint bars", "Degradation slope (s/lap)", "Optimal pit window alerts"],
    accentColor: "text-amber-400",
  },
  {
    id: "replay",
    title: "Interactive Session Replay Tower (24 Rounds)",
    shortTitle: "Session Replay",
    href: "/pro/replay",
    badge: "1X / 2X / 4X SCRUBBER",
    tagline:
      "Step through every 2027 Grand Prix and Sprint lap from Lap 1 to chequered flag across all 24 circuits including Portimao & Istanbul.",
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
      "2027 circuit-calibrated Win, Podium & Top-10 probability forecasts built on real Qualifying grids and Safety Car history.",
    benefits: ["Quali-grid calibrated odds", "24-circuit overtake model", "Win & Podium % matrix"],
    accentColor: "text-sky-400",
  },
];
