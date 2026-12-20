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
    powerUnit: "Mercedes-AMG High Performance Powertrains M18",
    chassis: "W18",
    teamPrincipal: "Toto Wolff",
    color: "#27F4D2",
    fallbackRank: 1,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Defending 2026 Constructors' and Drivers' World Champions entering 2027 with Andrea Kimi Antonelli and George Russell in the W18, engineered around the revised 58/42 ICE-ERS power split and refined X-Mode/Z-Mode active aerodynamics.",
    aeroFocus: "Low-drag rear beam wing efficiency & active-aero transition",
  },
  {
    id: "ferrari",
    name: "Ferrari",
    fullName: "Scuderia Ferrari HP",
    base: "Maranello, Italy",
    powerUnit: "Ferrari 067/7 Hybrid",
    chassis: "SF-27",
    teamPrincipal: "Benedetto Vigna (Interim)",
    color: "#E80020",
    fallbackRank: 2,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Reigning 2026 constructors' runner-up targeting the 2027 title with Charles Leclerc and Lewis Hamilton in the SF-27, pairing 420kW combustion gains with Maranello's hallmark braking stability.",
    aeroFocus: "High-downforce front-end bite & 375kW braking energy harvesting",
  },
  {
    id: "red_bull",
    name: "Red Bull Racing",
    fullName: "Oracle Red Bull Racing",
    base: "Milton Keynes, United Kingdom",
    powerUnit: "Red Bull Ford Powertrains DM02",
    chassis: "RB23",
    teamPrincipal: "Laurent Mekies",
    color: "#3671C6",
    fallbackRank: 3,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Entering year two of its Red Bull Ford Powertrains era with Max Verstappen and Isack Hadjar, tuning the RB23 for the 2027 300mm bib setback and pronounced aerodynamic rake.",
    aeroFocus: "High-speed aero efficiency & late trail-braking stability",
  },
  {
    id: "mclaren",
    name: "McLaren",
    fullName: "McLaren Mastercard Formula 1 Team",
    base: "Woking, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M18",
    chassis: "MCL41",
    teamPrincipal: "Andrea Stella",
    color: "#FF8000",
    fallbackRank: 4,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Continuing with Lando Norris (#4) and Oscar Piastri in the MCL41, combining Mercedes customer power with Woking's class-leading Pirelli compound preservation in long green-flag race stints.",
    aeroFocus: "Tyre-friendly peak downforce & long-stint race trim pace",
  },
  {
    id: "rb",
    name: "RB F1 Team",
    fullName: "Visa Cash App Racing Bulls Formula One Team",
    base: "Faenza, Italy & Bicester, United Kingdom",
    powerUnit: "Red Bull Ford Powertrains DM02",
    chassis: "VCARB 04",
    teamPrincipal: "Alan Permane",
    color: "#6692FF",
    fallbackRank: 5,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "2026 top midfield finisher retaining Liam Lawson and Arvid Lindblad in the VCARB 04, targeting regular Q3 appearances and aggressive Overtake Mode racecraft across 24 rounds.",
    aeroFocus: "Compact packaging & kerb compliance through chicanes",
  },
  {
    id: "alpine",
    name: "Alpine",
    fullName: "BWT Alpine Formula One Team",
    base: "Enstone, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M18",
    chassis: "A527",
    teamPrincipal: "Flavio Briatore",
    color: "#FF87BC",
    fallbackRank: 6,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Building on its customer Mercedes power unit foundation with Pierre Gasly and Franco Colapinto in the A527 under Team Principal Flavio Briatore.",
    aeroFocus: "Slippery low-drag straight-line trim",
  },
  {
    id: "haas",
    name: "Haas F1 Team",
    fullName: "TGR Haas F1 Team",
    base: "Kannapolis, USA & Banbury, UK",
    powerUnit: "Ferrari 067/7 Hybrid",
    chassis: "VF-27",
    teamPrincipal: "Ayao Komatsu",
    color: "#B6BABD",
    fallbackRank: 7,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Fielding Oliver Bearman alongside Brazilian rookie Rafael Câmara (#50) in the Ferrari-powered VF-27 under Ayao Komatsu, balancing single-lap agility with disciplined Sunday stint wear.",
    aeroFocus: "Predictable rear-end balance & qualifying single-lap traction",
  },
  {
    id: "audi",
    name: "Audi",
    fullName: "Audi Revolut F1 Team",
    base: "Hinwil, Switzerland & Neuburg, Germany",
    powerUnit: "Audi AFR 27 Hybrid",
    chassis: "R27",
    teamPrincipal: "Mattia Binotto",
    color: "#F50537",
    fallbackRank: 8,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Audi's second full factory campaign with Nico Hülkenberg and Gabriel Bortoleto in the R27, led by Mattia Binotto and leveraging the 2027 420kW ICE and 375kW ERS harvesting updates.",
    aeroFocus: "Factory works integration & energy recovery balance",
  },
  {
    id: "williams",
    name: "Williams",
    fullName: "Atlassian Williams F1 Team",
    base: "Grove, United Kingdom",
    powerUnit: "Mercedes-AMG High Performance Powertrains M18",
    chassis: "FW50",
    teamPrincipal: "James Vowles",
    color: "#64C4FF",
    fallbackRank: 9,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Celebrating its landmark FW50 chassis designation with Carlos Sainz and Alexander Albon, focusing on speed-trap efficiency at Monza, Baku, and Jeddah alongside medium-speed corner rotation.",
    aeroFocus: "Low-drag straight-line efficiency & heavy braking stability",
  },
  {
    id: "aston_martin",
    name: "Aston Martin",
    fullName: "Aston Martin Aramco Honda F1 Team",
    base: "Silverstone, United Kingdom",
    powerUnit: "Honda RA627H",
    chassis: "AMR27",
    teamPrincipal: "Jonathan Wheatley",
    color: "#229971",
    fallbackRank: 10,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Entering 2027 with Team Principal Jonathan Wheatley alongside Adrian Newey's technical architecture and year-two Honda works power unit integration for Fernando Alonso and Lance Stroll.",
    aeroFocus: "Undercut floor packaging & corner-exit stability",
  },
  {
    id: "cadillac",
    name: "Cadillac F1 Team",
    fullName: "Cadillac Formula 1 Team",
    base: "Fishers, USA & Silverstone, UK",
    powerUnit: "Ferrari 067/7 Hybrid",
    chassis: "MAC-27",
    teamPrincipal: "Marcin Budkowski",
    color: "#D4AF37",
    fallbackRank: 11,
    fallbackPoints: 0,
    fallbackWins: 0,
    summary:
      "Targeting breakthrough 2027 points in its sophomore season with Team Principal Marcin Budkowski and veteran race winners Valtteri Bottas and Sergio Pérez driving the MAC-27.",
    aeroFocus: "Baseline durability & aero correlation across 24 venues",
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
