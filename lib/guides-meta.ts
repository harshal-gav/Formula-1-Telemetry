export interface GuideSummary {
  slug: string;
  title: string;
  description: string;
  readTime: string;
  category: string;
  highlight: string;
}

export const ALL_GUIDES_LIST: GuideSummary[] = [
  {
    slug: "how-to-read-f1-telemetry",
    title: "How to Read an F1 Telemetry Trace: Beginner to Pro Guide",
    description:
      "Learn how to interpret speed traces, throttle application percentages, braking points, and gear shifts to spot where drivers gain lap time.",
    readTime: "7 min read",
    category: "Telemetry Analysis",
    highlight: "Speed, Throttle, Brake & Gear Trace Interpretation",
  },
  {
    slug: "undercut-vs-overcut-explained",
    title: "Undercut vs Overcut in F1: Pit Strategy Mechanics Explained",
    description:
      "Understand the telemetry and delta mechanics behind undercuts and overcuts. When does fresh tyre out-lap pace defeat old tyre track position?",
    readTime: "6 min read",
    category: "Race Strategy",
    highlight: "Pit Window Timing, Out-Lap Deltas & Tyre Temperature",
  },
  {
    slug: "what-is-drs-in-f1-telemetry",
    title: "What is DRS and How is it Shown in Telemetry Traces?",
    description:
      "Explore the engineering physics of the Drag Reduction System and Overtake Mode. Discover how straightline drag reduction appears on speed traces.",
    readTime: "5 min read",
    category: "Aerodynamics",
    highlight: "Drag Reduction Coefficient & Speed Trap Deltas",
  },
  {
    slug: "tyre-degradation-models-explained",
    title: "How F1 Tyre Degradation Models Work: Thermal vs Mechanical Wear",
    description:
      "Deep dive into tyre degradation curves, the thermal cliff, compound crossover points, and stint pacing simulations used on the pitwall.",
    readTime: "8 min read",
    category: "Tyre Dynamics",
    highlight: "Stint Decay Slopes, Thermal Blistering & Pit Windows",
  },
  {
    slug: "2027-f1-active-aerodynamics-telemetry",
    title: "2027 F1 Active Aerodynamics (X-Mode/Z-Mode) & 58/42 Hybrid Telemetry",
    description:
      "Master 2027 Formula 1 technical regulations: how the 420kW ICE / 300kW MGU-K (58/42) split, 375kW harvesting, 350kW Overtake Mode, and active aero appear on telemetry.",
    readTime: "8 min read",
    category: "2027 Regulations",
    highlight: "58/42 Hybrid Power, 375kW Regen & Overtake Mode",
  },
  {
    slug: "f1-sector-times-purple-mini-sectors-explained",
    title: "F1 Sector Times, Purple Sectors & 24 Mini-Sectors Explained",
    description:
      "Decode official FIA purple, green, and yellow sector colors alongside 24-segment timing loops to identify millisecond corner-by-corner gains.",
    readTime: "6 min read",
    category: "Timing Loops",
    highlight: "Purple vs Green Micro-Sectors & Theoretical Best Laps",
  },
  {
    slug: "how-to-read-f1-live-timing-tower",
    title: "How to Read an F1 Live Timing Tower: Intervals, Pit Windows & Flags",
    description:
      "Learn how race engineers monitor gap to leader, car intervals, tyre stint age, pit lane loss windows, and yellow/SC flags on the live timing board.",
    readTime: "7 min read",
    category: "Race Engineering",
    highlight: "Interval Gaps, Undercut Windows & Race Control Flags",
  },
  {
    slug: "f1-braking-telemetry-trail-braking-g-force",
    title: "F1 Braking Telemetry: Trail Braking, 5G Deceleration & Apex Speed",
    description:
      "Analyze longitudinal 5G braking spikes, brake migration release curves, and how smooth trail-braking rotates the nose toward peak apex velocity.",
    readTime: "7 min read",
    category: "Vehicle Dynamics",
    highlight: "Peak Braking Load, Trail Release & Corner Rotation",
  },
];
