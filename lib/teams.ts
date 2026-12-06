export interface TeamProfile {
  id: string;
  name: string;
  fullName: string;
  base: string;
  powerUnit: string;
  chassis: string;
  teamPrincipal: string;
  color: string;
  fallbackRank: number;
  fallbackPoints: number;
  fallbackWins: number;
  summary: string;
  aeroFocus: string;
}

export const TEAM_PROFILES: TeamProfile[] = [
  {
    id: "mercedes",
    name: "Mercedes",
    fullName: "Mercedes-AMG PETRONAS Formula One Team",
    base: "Brackley & Brixworth, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M17",
    chassis: "W17",
    teamPrincipal: "Toto Wolff",
    color: "#27F4D2",
    fallbackRank: 1,
    fallbackPoints: 709,
    fallbackWins: 13,
    summary:
      "Dominant 2026 benchmark under the new hybrid regulations, leading both championships with blistering straight-line efficiency and mechanical traction out of low-speed corners.",
    aeroFocus: "Low-drag rear beam wing efficiency & balanced active-aero transition",
  },
  {
    id: "ferrari",
    name: "Ferrari",
    fullName: "Scuderia Ferrari HP",
    base: "Maranello, Italy",
    powerUnit: "Ferrari 067/6 Hybrid",
    chassis: "SF-26",
    teamPrincipal: "Frédéric Vasseur",
    color: "#E80020",
    fallbackRank: 2,
    fallbackPoints: 531,
    fallbackWins: 2,
    summary:
      "Strong braking stability and medium-speed corner rotation with Charles Leclerc and Lewis Hamilton extracting relentless thermal consistency across high-temp circuits.",
    aeroFocus: "High-downforce front-end bite & strong traction deployment",
  },
  {
    id: "red_bull",
    name: "Red Bull Racing",
    fullName: "Oracle Red Bull Racing",
    base: "Milton Keynes, United Kingdom",
    powerUnit: "Red Bull Ford Powertrains DM01",
    chassis: "RB22",
    teamPrincipal: "Laurent Mekies",
    color: "#3671C6",
    fallbackRank: 3,
    fallbackPoints: 456,
    fallbackWins: 4,
    summary:
      "Combining Red Bull's in-house Ford power unit architecture with aggressive rake/ground-effect active aero, consistently topping qualifying sector deltas on street and power tracks.",
    aeroFocus: "High-speed aero efficiency & late trail-braking stability",
  },
  {
    id: "mclaren",
    name: "McLaren",
    fullName: "McLaren Mastercard Formula 1 Team",
    base: "Woking, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M17",
    chassis: "MCL40",
    teamPrincipal: "Andrea Stella",
    color: "#FF8000",
    fallbackRank: 4,
    fallbackPoints: 456,
    fallbackWins: 3,
    summary:
      "Exceptionally gentle on Pirelli compounds during long green-flag race stints, excelling in swept high-g corners such as Suzuka Esses, Hungaroring, and Zandvoort.",
    aeroFocus: "Tyre-friendly peak downforce & long-stint race trim pace",
  },
  {
    id: "rb",
    name: "RB F1 Team",
    fullName: "Visa Cash App Racing Bulls Formula One Team",
    base: "Faenza, Italy & Bicester, United Kingdom",
    powerUnit: "Red Bull Ford Powertrains DM01",
    chassis: "VCARB 03",
    teamPrincipal: "Alan Permane",
    color: "#6692FF",
    fallbackRank: 5,
    fallbackPoints: 116,
    fallbackWins: 0,
    summary:
      "Lead midfield pacesetter on mechanical bump absorption and sharp single-lap qualifying warm-up, regularly fighting inside Q3 across technical tracks.",
    aeroFocus: "Compact packaging & kerb compliance through chicanes",
  },
  {
    id: "alpine",
    name: "Alpine",
    fullName: "BWT Alpine Formula One Team",
    base: "Enstone, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M17",
    chassis: "A526",
    teamPrincipal: "Flavio Briatore",
    color: "#FF87BC",
    fallbackRank: 6,
    fallbackPoints: 87,
    fallbackWins: 0,
    summary:
      "Customer Mercedes power unit transition unlocked major gains in MGU-K electrical deployment and top-end straight-line speed traps throughout 2026.",
    aeroFocus: "Slippery low-drag straight-line trim",
  },
  {
    id: "haas",
    name: "Haas F1 Team",
    fullName: "TGR Haas F1 Team",
    base: "Kannapolis, USA & Banbury, UK",
    powerUnit: "Ferrari 067/6 Hybrid",
    chassis: "VF-26",
    teamPrincipal: "Ayao Komatsu",
    color: "#B6BABD",
    fallbackRank: 7,
    fallbackPoints: 31,
    fallbackWins: 0,
    summary:
      "Agile midfield challenger leveraging Ferrari power unit torque and disciplined one-stop tyre management to score key Sunday points.",
    aeroFocus: "Predictable rear-end balance & qualifying single-lap traction",
  },
  {
    id: "audi",
    name: "Audi",
    fullName: "Audi Revolut F1 Team",
    base: "Hinwil, Switzerland & Neuburg, Germany",
    powerUnit: "Audi AFR 26 Hybrid",
    chassis: "R26",
    teamPrincipal: "Jonathan Wheatley",
    color: "#52E252",
    fallbackRank: 8,
    fallbackPoints: 29,
    fallbackWins: 0,
    summary:
      "Audi's debut works Formula 1 entry with a clean-sheet Neuburg hybrid power unit, showing steady in-season electrical harvesting progression and wet/mixed-condition pace.",
    aeroFocus: "Foundational factory works integration & energy recovery balance",
  },
  {
    id: "williams",
    name: "Williams",
    fullName: "Atlassian Williams F1 Team",
    base: "Grove, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M17",
    chassis: "FW48",
    teamPrincipal: "James Vowles",
    color: "#64C4FF",
    fallbackRank: 9,
    fallbackPoints: 16,
    fallbackWins: 0,
    summary:
      "Fast on low-downforce speed-trap circuits such as Monza, Baku, and Las Vegas with strong experienced driver pairing Carlos Sainz and Alex Albon.",
    aeroFocus: "Low-drag straight-line efficiency & heavy braking stability",
  },
  {
    id: "aston_martin",
    name: "Aston Martin",
    fullName: "Aston Martin Aramco Honda F1 Team",
    base: "Silverstone, United Kingdom",
    powerUnit: "Honda RA626H",
    chassis: "AMR26",
    teamPrincipal: "Adrian Newey",
    color: "#229971",
    fallbackRank: 10,
    fallbackPoints: 7,
    fallbackWins: 0,
    summary:
      "Transitioning into a full Honda works partnership in 2026 under Adrian Newey's technical leadership while debugging early-era power unit thermal packaging.",
    aeroFocus: "Undercut floor packaging & corner-exit stability",
  },
  {
    id: "cadillac",
    name: "Cadillac F1 Team",
    fullName: "Cadillac Formula 1 Team",
    base: "Fishers, USA & Silverstone, UK",
    powerUnit: "Ferrari 067/6 Hybrid",
    chassis: "MAC-26",
    teamPrincipal: "Graeme Lowdon",
    color: "#C8102E",
    fallbackRank: 11,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Formula 1's 11th constructor on the 2026 grid, building operational mileage and race-finish reliability with veteran race winners Valtteri Bottas and Sergio Pérez.",
    aeroFocus: "Baseline durability & aero correlation across 23 venues",
  },
];

export function normalizeTeamSlug(input: string): string {
  const clean = decodeURIComponent(input).toLowerCase().trim().replace(/[\s-]+/g, "_");
  if (clean === "racing_bulls" || clean === "vcarb") return "rb";
  if (clean === "haas_f1_team") return "haas";
  if (clean === "red_bull_racing") return "red_bull";
  if (clean === "cadillac_f1_team") return "cadillac";
  if (clean === "sauber" || clean === "kick_sauber") return "audi";
  return clean;
}

export function findTeamProfile(slug: string): TeamProfile | undefined {
  const norm = normalizeTeamSlug(slug);
  return TEAM_PROFILES.find(
    (t) =>
      t.id === norm ||
      t.name.toLowerCase().replace(/[^a-z0-9]+/g, "_") === norm ||
      t.fullName.toLowerCase().includes(norm.replace(/_/g, " "))
  );
}
