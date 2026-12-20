import { SEASON_YEAR } from "./season";

export type GrandPrixStatus = "completed" | "upcoming" | "live";

export type GrandPrixWeekendStage =
  | "race_live"
  | "session_live"
  | "weekend_live"
  | "completed"
  | "upcoming";

export interface GrandPrixSessionWindow {
  sessionKey?: number;
  name: string;
  type: string;
  dateStart: string;
  dateEnd: string;
}

export interface GrandPrixWeekendInfo {
  status: GrandPrixStatus;
  stage: GrandPrixWeekendStage;
  label: string;
  detail: string;
  activeSession?: GrandPrixSessionWindow | null;
  latestCompletedSession?: GrandPrixSessionWindow | null;
  nextSession?: GrandPrixSessionWindow | null;
}

export interface GrandPrixCircuit {
  id: string;
  name: string;
  circuitName: string;
  country: string;
  locality?: string;
  round: number;
  date: string;
  time?: string;
  sprintWeekend?: boolean;
  lapDistanceMeters: number;
  totalLaps: number;
  baseLapTimeSeconds: number;
  overtakingDifficulty: "Low" | "Medium" | "High";
  safetyCarProbability: number;
  topSpeedTrapKmH: number;
  drsZones: number;
  description: string;
  status: GrandPrixStatus;
  weekendInfo?: GrandPrixWeekendInfo;

  // Enriched circuit telemetry specifications
  turns: number;
  fullThrottlePercent: number;
  heavyBrakingZones: number;
  gearShiftsPerLap: number;
  keyApexTurns: string;
  pitLaneDeltaSeconds: number;
  weather: {
    trackTemp: number;
    airTemp: number;
    rainProbability: number;
    condition: string;
  };
  lapRecord: {
    time: string;
    driver: string;
    year: number;
  };
  result?: {
    winner: string;
    team: string;
    winningTime: string;
    p2: string;
    p3: string;
    fastestLap: string;
  };
}

export const GRAND_PRIX_LIST: GrandPrixCircuit[] = [
  {
    id: "sakhir",
    name: "Bahrain Grand Prix",
    circuitName: "Bahrain International Circuit",
    country: "Bahrain",
    locality: "Sakhir",
    round: 1,
    date: "2027-03-14",
    time: "15:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5412,
    totalLaps: 57,
    baseLapTimeSeconds: 88.5,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.55,
    topSpeedTrapKmH: 338.4,
    drsZones: 3,
    description: "2027 season-opening Sprint weekend in the desert featuring abrasive asphalt, heavy rear-limited traction demands, and three long acceleration corridors.",
    status: "upcoming",
    turns: 15,
    fullThrottlePercent: 64,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 52,
    keyApexTurns: "Turn 1 / Turn 4 / Turn 10 Lockup",
    pitLaneDeltaSeconds: 23.5,
    weather: { trackTemp: 31, airTemp: 25, rainProbability: 0, condition: "NIGHT / DRY" },
    lapRecord: { time: "1:31.447", driver: "P. de la Rosa", year: 2005 },
  },
  {
    id: "jeddah",
    name: "Saudi Arabian Grand Prix",
    circuitName: "Jeddah Corniche Circuit",
    country: "Saudi Arabia",
    locality: "Jeddah",
    round: 2,
    date: "2027-03-21",
    time: "18:00:00Z",
    lapDistanceMeters: 6174,
    totalLaps: 50,
    baseLapTimeSeconds: 89.2,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.7,
    topSpeedTrapKmH: 345.8,
    drsZones: 3,
    description: "Ultra-fast Red Sea night street circuit flanked by blind concrete walls, sweeping 260+ km/h corners, and massive electrical harvesting demands.",
    status: "upcoming",
    turns: 27,
    fullThrottlePercent: 79,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 54,
    keyApexTurns: "Turn 13 Banked Hairpin / Turn 27",
    pitLaneDeltaSeconds: 22.8,
    weather: { trackTemp: 32, airTemp: 27, rainProbability: 0, condition: "NIGHT / WARM" },
    lapRecord: { time: "1:30.734", driver: "L. Hamilton", year: 2021 },
  },
  {
    id: "albert_park",
    name: "Australian Grand Prix",
    circuitName: "Albert Park Grand Prix Circuit",
    country: "Australia",
    locality: "Melbourne",
    round: 3,
    date: "2027-04-04",
    time: "05:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5278,
    totalLaps: 58,
    baseLapTimeSeconds: 79.8,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.65,
    topSpeedTrapKmH: 336.0,
    drsZones: 4,
    description: "High-speed parkland circuit around Albert Park Lake hosting a 2027 Sprint weekend with rapid direction changes through Turns 9 and 10.",
    status: "upcoming",
    turns: 14,
    fullThrottlePercent: 74,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 56,
    keyApexTurns: "Turn 9 / Turn 10",
    pitLaneDeltaSeconds: 20.2,
    weather: { trackTemp: 34, airTemp: 24, rainProbability: 10, condition: "DRY / SUNNY" },
    lapRecord: { time: "1:19.813", driver: "C. Leclerc", year: 2024 },
  },
  {
    id: "suzuka",
    name: "Japanese Grand Prix",
    circuitName: "Suzuka Circuit",
    country: "Japan",
    locality: "Suzuka",
    round: 4,
    date: "2027-04-11",
    time: "06:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5807,
    totalLaps: 53,
    baseLapTimeSeconds: 91.5,
    overtakingDifficulty: "High",
    safetyCarProbability: 0.5,
    topSpeedTrapKmH: 334.8,
    drsZones: 2,
    description: "Iconic figure-eight Sprint circuit testing aerodynamic efficiency through the high-g Sector 1 Esses, Degner corners, and 130R.",
    status: "upcoming",
    turns: 18,
    fullThrottlePercent: 68,
    heavyBrakingZones: 2,
    gearShiftsPerLap: 48,
    keyApexTurns: "Sector 1 Esses / 130R",
    pitLaneDeltaSeconds: 22.1,
    weather: { trackTemp: 24, airTemp: 18, rainProbability: 20, condition: "MILD / DRY" },
    lapRecord: { time: "1:30.983", driver: "L. Hamilton", year: 2019 },
  },
  {
    id: "shanghai",
    name: "Chinese Grand Prix",
    circuitName: "Shanghai International Circuit",
    country: "China",
    locality: "Shanghai",
    round: 5,
    date: "2027-04-18",
    time: "07:00:00Z",
    lapDistanceMeters: 5451,
    totalLaps: 56,
    baseLapTimeSeconds: 94.2,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.55,
    topSpeedTrapKmH: 342.5,
    drsZones: 2,
    description: "Famous for the tightening 270-degree Turn 1 snail complex and massive 1.2 km back straight leading into Turn 14 hairpin.",
    status: "upcoming",
    turns: 16,
    fullThrottlePercent: 58,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 51,
    keyApexTurns: "Turn 1 / Turn 14",
    pitLaneDeltaSeconds: 22.4,
    weather: { trackTemp: 27, airTemp: 20, rainProbability: 25, condition: "OVERCAST" },
    lapRecord: { time: "1:32.238", driver: "M. Schumacher", year: 2004 },
  },
  {
    id: "miami",
    name: "Miami Grand Prix",
    circuitName: "Miami International Autodrome",
    country: "USA",
    locality: "Miami",
    round: 6,
    date: "2027-05-02",
    time: "20:00:00Z",
    lapDistanceMeters: 5412,
    totalLaps: 57,
    baseLapTimeSeconds: 90.1,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.65,
    topSpeedTrapKmH: 344.2,
    drsZones: 3,
    description: "Complex temporary circuit wrapped around Hard Rock Stadium featuring high track temperatures and a twisty marina chicane.",
    status: "upcoming",
    turns: 19,
    fullThrottlePercent: 62,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 52,
    keyApexTurns: "Turn 11 / Turn 17",
    pitLaneDeltaSeconds: 21.8,
    weather: { trackTemp: 48, airTemp: 31, rainProbability: 15, condition: "HOT / SUNNY" },
    lapRecord: { time: "1:29.708", driver: "M. Verstappen", year: 2023 },
  },
  {
    id: "villeneuve",
    name: "Canadian Grand Prix",
    circuitName: "Circuit Gilles Villeneuve",
    country: "Canada",
    locality: "Montreal",
    round: 7,
    date: "2027-05-23",
    time: "19:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 4361,
    totalLaps: 70,
    baseLapTimeSeconds: 73.5,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.75,
    topSpeedTrapKmH: 341.0,
    drsZones: 2,
    description: "Stop-and-go Sprint blast along the Île Notre-Dame requiring stiff kerb compliance and braking precision into the Wall of Champions.",
    status: "upcoming",
    turns: 14,
    fullThrottlePercent: 60,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 54,
    keyApexTurns: "Turn 10 Hairpin / Wall of Champions",
    pitLaneDeltaSeconds: 19.5,
    weather: { trackTemp: 30, airTemp: 22, rainProbability: 35, condition: "VARIABLE" },
    lapRecord: { time: "1:13.078", driver: "V. Bottas", year: 2019 },
  },
  {
    id: "monaco",
    name: "Monaco Grand Prix",
    circuitName: "Circuit de Monaco",
    country: "Monaco",
    locality: "Monte Carlo",
    round: 8,
    date: "2027-06-06",
    time: "13:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 3337,
    totalLaps: 78,
    baseLapTimeSeconds: 74.0,
    overtakingDifficulty: "High",
    safetyCarProbability: 0.85,
    topSpeedTrapKmH: 292.5,
    drsZones: 1,
    description: "The jewel of the calendar joining the 2027 Sprint roster. Ultra-low speed street circuit punishing any millimetric deviation through Casino Square and Swimming Pool.",
    status: "upcoming",
    turns: 19,
    fullThrottlePercent: 45,
    heavyBrakingZones: 2,
    gearShiftsPerLap: 50,
    keyApexTurns: "Sainte Dévote / Swimming Pool",
    pitLaneDeltaSeconds: 24.5,
    weather: { trackTemp: 42, airTemp: 26, rainProbability: 5, condition: "WARM / SUNNY" },
    lapRecord: { time: "1:12.909", driver: "L. Hamilton", year: 2021 },
  },
  {
    id: "portimao",
    name: "Portuguese Grand Prix",
    circuitName: "Algarve International Circuit",
    country: "Portugal",
    locality: "Portimão",
    round: 9,
    date: "2027-06-20",
    time: "14:00:00Z",
    lapDistanceMeters: 4653,
    totalLaps: 66,
    baseLapTimeSeconds: 78.7,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.45,
    topSpeedTrapKmH: 325.0,
    drsZones: 1,
    description: "Dramatic Algarve rollercoaster returning to the 2027 Formula 1 calendar with blind crest approaches, heavy elevation drops, and late-braking into Turn 1.",
    status: "upcoming",
    turns: 15,
    fullThrottlePercent: 64,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 47,
    keyApexTurns: "Turn 1 Downhill / Turn 5 Hairpin / Turn 15",
    pitLaneDeltaSeconds: 27.1,
    weather: { trackTemp: 39, airTemp: 26, rainProbability: 10, condition: "SUNNY / WINDY" },
    lapRecord: { time: "1:18.750", driver: "L. Hamilton", year: 2020 },
  },
  {
    id: "silverstone",
    name: "British Grand Prix",
    circuitName: "Silverstone Circuit",
    country: "UK",
    locality: "Silverstone",
    round: 10,
    date: "2027-07-04",
    time: "14:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5891,
    totalLaps: 52,
    baseLapTimeSeconds: 88.0,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.65,
    topSpeedTrapKmH: 341.5,
    drsZones: 2,
    description: "The home of Formula 1 hosting a 2027 Sprint weekend. Demands maximum high-speed aerodynamic downforce through Maggotts-Becketts-Chapel.",
    status: "upcoming",
    turns: 18,
    fullThrottlePercent: 72,
    heavyBrakingZones: 2,
    gearShiftsPerLap: 48,
    keyApexTurns: "Maggotts-Becketts-Chapel / Copse",
    pitLaneDeltaSeconds: 21.0,
    weather: { trackTemp: 31, airTemp: 21, rainProbability: 35, condition: "MIXED" },
    lapRecord: { time: "1:27.097", driver: "M. Verstappen", year: 2020 },
  },
  {
    id: "red_bull_ring",
    name: "Austrian Grand Prix",
    circuitName: "Red Bull Ring",
    country: "Austria",
    locality: "Spielberg",
    round: 11,
    date: "2027-07-11",
    time: "13:00:00Z",
    lapDistanceMeters: 4318,
    totalLaps: 71,
    baseLapTimeSeconds: 67.5,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.6,
    topSpeedTrapKmH: 338.0,
    drsZones: 3,
    description: "Sub-68-second rollercoaster in the Styrian mountains with three consecutive acceleration corridors promoting constant slipstream battles.",
    status: "upcoming",
    turns: 10,
    fullThrottlePercent: 67,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 40,
    keyApexTurns: "Turn 3 Uphill Lockup / Turn 4",
    pitLaneDeltaSeconds: 20.1,
    weather: { trackTemp: 38, airTemp: 25, rainProbability: 20, condition: "ALPINE / DRY" },
    lapRecord: { time: "1:05.619", driver: "C. Sainz", year: 2020 },
  },
  {
    id: "spa",
    name: "Belgian Grand Prix",
    circuitName: "Circuit de Spa-Francorchamps",
    country: "Belgium",
    locality: "Spa",
    round: 12,
    date: "2027-07-25",
    time: "13:00:00Z",
    lapDistanceMeters: 7004,
    totalLaps: 44,
    baseLapTimeSeconds: 104.2,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.7,
    topSpeedTrapKmH: 348.6,
    drsZones: 2,
    description: "The Ardennes cathedral of motorsport and longest track on the 2027 calendar. Massive elevation shifts from Eau Rouge/Raidillon to Pouhon and Blanchimont.",
    status: "upcoming",
    turns: 19,
    fullThrottlePercent: 70,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 44,
    keyApexTurns: "Eau Rouge / Pouhon Double Apex",
    pitLaneDeltaSeconds: 22.8,
    weather: { trackTemp: 26, airTemp: 19, rainProbability: 40, condition: "VARIABLE / RAIN RISK" },
    lapRecord: { time: "1:46.286", driver: "V. Bottas", year: 2018 },
  },
  {
    id: "hungaroring",
    name: "Hungarian Grand Prix",
    circuitName: "Hungaroring",
    country: "Hungary",
    locality: "Budapest",
    round: 13,
    date: "2027-08-01",
    time: "13:00:00Z",
    lapDistanceMeters: 4381,
    totalLaps: 70,
    baseLapTimeSeconds: 77.2,
    overtakingDifficulty: "High",
    safetyCarProbability: 0.5,
    topSpeedTrapKmH: 322.0,
    drsZones: 2,
    description: "Monaco without the walls. A relentless rhythm of continuous medium-speed corners testing mechanical grip and thermal stamina.",
    status: "upcoming",
    turns: 14,
    fullThrottlePercent: 55,
    heavyBrakingZones: 2,
    gearShiftsPerLap: 50,
    keyApexTurns: "Turn 1 Downhill / Turn 4 Crest",
    pitLaneDeltaSeconds: 21.6,
    weather: { trackTemp: 49, airTemp: 32, rainProbability: 10, condition: "EXTREME HEAT" },
    lapRecord: { time: "1:16.627", driver: "L. Hamilton", year: 2020 },
  },
  {
    id: "monza",
    name: "Italian Grand Prix",
    circuitName: "Autodromo Nazionale di Monza",
    country: "Italy",
    locality: "Monza",
    round: 14,
    date: "2027-09-05",
    time: "13:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5793,
    totalLaps: 53,
    baseLapTimeSeconds: 81.5,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.6,
    topSpeedTrapKmH: 354.2,
    drsZones: 2,
    description: "The Temple of Speed hosting a 2027 Sprint weekend. Teams run low-drag active aero trim to exceed 350 km/h before brutal braking into Prima Variante.",
    status: "upcoming",
    turns: 11,
    fullThrottlePercent: 78,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 42,
    keyApexTurns: "Prima Variante / Parabolica",
    pitLaneDeltaSeconds: 24.2,
    weather: { trackTemp: 41, airTemp: 28, rainProbability: 5, condition: "WARM / SUNNY" },
    lapRecord: { time: "1:21.046", driver: "R. Barrichello", year: 2004 },
  },
  {
    id: "madring",
    name: "Spanish Grand Prix",
    circuitName: "Madring",
    country: "Spain",
    locality: "Madrid",
    round: 15,
    date: "2027-09-12",
    time: "13:00:00Z",
    lapDistanceMeters: 5414,
    totalLaps: 57,
    baseLapTimeSeconds: 95.5,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.7,
    topSpeedTrapKmH: 340.2,
    drsZones: 2,
    description: "The dynamic hybrid circuit around IFEMA Madrid combining street barriers with purpose-built grand prix curves and a banked loop.",
    status: "upcoming",
    turns: 22,
    fullThrottlePercent: 61,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 54,
    keyApexTurns: "Turn 1 Chicane / Banked Turn 10",
    pitLaneDeltaSeconds: 21.5,
    weather: { trackTemp: 36, airTemp: 26, rainProbability: 10, condition: "SUNNY" },
    lapRecord: { time: "1:35.587", driver: "G. Russell", year: 2026 },
  },
  {
    id: "baku",
    name: "Azerbaijan Grand Prix",
    circuitName: "Baku City Circuit",
    country: "Azerbaijan",
    locality: "Baku",
    round: 16,
    date: "2027-09-26",
    time: "11:00:00Z",
    lapDistanceMeters: 6003,
    totalLaps: 51,
    baseLapTimeSeconds: 103.0,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.75,
    topSpeedTrapKmH: 351.4,
    drsZones: 2,
    description: "City of extremes. The impossibly narrow 7.6-meter Old Town castle section transitions into a blistering 2.2 km full-throttle blast along the Caspian Sea.",
    status: "upcoming",
    turns: 20,
    fullThrottlePercent: 66,
    heavyBrakingZones: 5,
    gearShiftsPerLap: 58,
    keyApexTurns: "Castle Section / Turn 1 Hard Braking",
    pitLaneDeltaSeconds: 21.2,
    weather: { trackTemp: 32, airTemp: 24, rainProbability: 5, condition: "WINDY / DRY" },
    lapRecord: { time: "1:43.009", driver: "C. Leclerc", year: 2019 },
  },
  {
    id: "istanbul",
    name: "Turkish Grand Prix",
    circuitName: "Intercity Istanbul Park",
    country: "Turkey",
    locality: "Istanbul",
    round: 17,
    date: "2027-10-03",
    time: "12:00:00Z",
    lapDistanceMeters: 5338,
    totalLaps: 58,
    baseLapTimeSeconds: 85.2,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.5,
    topSpeedTrapKmH: 328.0,
    drsZones: 2,
    description: "Counter-clockwise technical powerhouse returning for 2027, headlined by the relentless 4-apex Turn 8 lateral load test and heavy braking into Turn 12.",
    status: "upcoming",
    turns: 14,
    fullThrottlePercent: 65,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 49,
    keyApexTurns: "Turn 8 Quadruple Apex / Turn 12 Hairpin",
    pitLaneDeltaSeconds: 22.3,
    weather: { trackTemp: 30, airTemp: 21, rainProbability: 25, condition: "COOL / BREEZY" },
    lapRecord: { time: "1:24.770", driver: "J. P. Montoya", year: 2005 },
  },
  {
    id: "marina_bay",
    name: "Singapore Grand Prix",
    circuitName: "Marina Bay Street Circuit",
    country: "Singapore",
    locality: "Marina Bay",
    round: 18,
    date: "2027-10-10",
    time: "12:00:00Z",
    lapDistanceMeters: 4940,
    totalLaps: 62,
    baseLapTimeSeconds: 96.5,
    overtakingDifficulty: "High",
    safetyCarProbability: 1.0,
    topSpeedTrapKmH: 312.4,
    drsZones: 3,
    description: "The most physically brutal night race on the calendar with 100% historical safety car deployments and ambient cockpit temperatures over 50°C.",
    status: "upcoming",
    turns: 19,
    fullThrottlePercent: 51,
    heavyBrakingZones: 5,
    gearShiftsPerLap: 62,
    keyApexTurns: "Turn 1-2-3 / Padang Hairpin",
    pitLaneDeltaSeconds: 28.5,
    weather: { trackTemp: 37, airTemp: 30, rainProbability: 25, condition: "NIGHT / HUMID" },
    lapRecord: { time: "1:34.486", driver: "D. Ricciardo", year: 2024 },
  },
  {
    id: "americas",
    name: "United States Grand Prix",
    circuitName: "Circuit of the Americas",
    country: "USA",
    locality: "Austin",
    round: 19,
    date: "2027-10-24",
    time: "20:00:00Z",
    lapDistanceMeters: 5513,
    totalLaps: 56,
    baseLapTimeSeconds: 96.0,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.55,
    topSpeedTrapKmH: 340.5,
    drsZones: 2,
    description: "Steep blind uphill climb into Turn 1 followed by rapid Silverstone-inspired esses and a technical multi-apex stadium section.",
    status: "upcoming",
    turns: 20,
    fullThrottlePercent: 61,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 54,
    keyApexTurns: "Turn 1 Blind Uphill / Sector 1 Esses",
    pitLaneDeltaSeconds: 21.0,
    weather: { trackTemp: 38, airTemp: 27, rainProbability: 10, condition: "WARM / CLEAR" },
    lapRecord: { time: "1:36.169", driver: "C. Leclerc", year: 2019 },
  },
  {
    id: "rodriguez",
    name: "Mexico City Grand Prix",
    circuitName: "Autódromo Hermanos Rodríguez",
    country: "Mexico",
    locality: "Mexico City",
    round: 20,
    date: "2027-10-31",
    time: "20:00:00Z",
    lapDistanceMeters: 4304,
    totalLaps: 71,
    baseLapTimeSeconds: 78.5,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.65,
    topSpeedTrapKmH: 356.8,
    drsZones: 3,
    description: "Sitting at 2,285m above sea level, the thin air reduces drag and aerodynamic downforce while challenging power unit cooling.",
    status: "upcoming",
    turns: 17,
    fullThrottlePercent: 54,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 45,
    keyApexTurns: "Turn 1 Braking / Foro Sol Stadium",
    pitLaneDeltaSeconds: 22.2,
    weather: { trackTemp: 44, airTemp: 23, rainProbability: 15, condition: "THIN AIR / DRY" },
    lapRecord: { time: "1:17.774", driver: "V. Bottas", year: 2021 },
  },
  {
    id: "interlagos",
    name: "São Paulo Grand Prix",
    circuitName: "Autódromo José Carlos Pace",
    country: "Brazil",
    locality: "São Paulo",
    round: 21,
    date: "2027-11-07",
    time: "17:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 4309,
    totalLaps: 71,
    baseLapTimeSeconds: 72.0,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.75,
    topSpeedTrapKmH: 342.0,
    drsZones: 2,
    description: "Counter-clockwise natural Sprint amphitheatre delivering dramatic overtakes through the Senna S and uphill charge along Arquibancadas.",
    status: "upcoming",
    turns: 15,
    fullThrottlePercent: 66,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 46,
    keyApexTurns: "Senna S / Descida do Lago",
    pitLaneDeltaSeconds: 21.0,
    weather: { trackTemp: 32, airTemp: 22, rainProbability: 40, condition: "OVERCAST" },
    lapRecord: { time: "1:10.540", driver: "V. Bottas", year: 2018 },
  },
  {
    id: "vegas",
    name: "Las Vegas Grand Prix",
    circuitName: "Las Vegas Strip Street Circuit",
    country: "USA",
    locality: "Las Vegas",
    round: 22,
    date: "2027-11-21",
    time: "04:00:00Z",
    lapDistanceMeters: 6201,
    totalLaps: 50,
    baseLapTimeSeconds: 94.5,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.75,
    topSpeedTrapKmH: 350.5,
    drsZones: 2,
    description: "Saturday night race (Nov 20 PST / Nov 21 UTC) along the neon boulevard of Las Vegas with chilly ambient track temperatures challenging tyre warmup.",
    status: "upcoming",
    turns: 17,
    fullThrottlePercent: 78,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 45,
    keyApexTurns: "Turn 1 Hairpin / Strip Straight into Turn 14",
    pitLaneDeltaSeconds: 21.5,
    weather: { trackTemp: 18, airTemp: 13, rainProbability: 0, condition: "NIGHT / COLD" },
    lapRecord: { time: "1:35.490", driver: "O. Piastri", year: 2023 },
  },
  {
    id: "losail",
    name: "Qatar Grand Prix",
    circuitName: "Lusail International Circuit",
    country: "Qatar",
    locality: "Lusail",
    round: 23,
    date: "2027-12-05",
    time: "16:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5419,
    totalLaps: 57,
    baseLapTimeSeconds: 83.2,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.5,
    topSpeedTrapKmH: 341.2,
    drsZones: 1,
    description: "Flowing medium-high speed Sprint circuit placing monumental lateral loads on tyre sidewalls under the desert floodlights.",
    status: "upcoming",
    turns: 16,
    fullThrottlePercent: 65,
    heavyBrakingZones: 2,
    gearShiftsPerLap: 50,
    keyApexTurns: "Triple Apex Turns 12-13-14",
    pitLaneDeltaSeconds: 24.0,
    weather: { trackTemp: 29, airTemp: 24, rainProbability: 0, condition: "NIGHT / BREEZY" },
    lapRecord: { time: "1:23.196", driver: "M. Verstappen", year: 2021 },
  },
  {
    id: "yas_marina",
    name: "Abu Dhabi Grand Prix",
    circuitName: "Yas Marina Circuit",
    country: "UAE",
    locality: "Abu Dhabi",
    round: 24,
    date: "2027-12-12",
    time: "13:00:00Z",
    sprintWeekend: true,
    lapDistanceMeters: 5281,
    totalLaps: 58,
    baseLapTimeSeconds: 86.0,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.5,
    topSpeedTrapKmH: 339.0,
    drsZones: 2,
    description: "Twilight 2027 Sprint season finale featuring a revised layout with banked sweeps at Turn 5 and Turn 9 promoting close racing.",
    status: "upcoming",
    turns: 16,
    fullThrottlePercent: 63,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 52,
    keyApexTurns: "Turn 5 Hairpin / Turn 9 Banked Corner",
    pitLaneDeltaSeconds: 22.0,
    weather: { trackTemp: 31, airTemp: 26, rainProbability: 0, condition: "TWILIGHT / CLEAR" },
    lapRecord: { time: "1:26.103", driver: "M. Verstappen", year: 2021 },
  },
  // Historical circuits kept for backwards-compatibility on /circuits/[id]
  {
    id: "catalunya",
    name: "Barcelona Grand Prix",
    circuitName: "Circuit de Barcelona-Catalunya",
    country: "Spain",
    locality: "Barcelona",
    round: 0,
    date: "2026-06-14",
    lapDistanceMeters: 4657,
    totalLaps: 66,
    baseLapTimeSeconds: 78.4,
    overtakingDifficulty: "Medium",
    safetyCarProbability: 0.45,
    topSpeedTrapKmH: 335.2,
    drsZones: 2,
    description: "Aerodynamic benchmark circuit punishing the front-left tyre through long, high-speed loaded sweepers like Turn 3.",
    status: "completed",
    turns: 14,
    fullThrottlePercent: 62,
    heavyBrakingZones: 3,
    gearShiftsPerLap: 46,
    keyApexTurns: "Turn 3 Sweeper / Turn 9",
    pitLaneDeltaSeconds: 22.0,
    weather: { trackTemp: 44, airTemp: 28, rainProbability: 5, condition: "HOT / SUNNY" },
    lapRecord: { time: "1:16.330", driver: "M. Verstappen", year: 2023 },
  },
  {
    id: "zandvoort",
    name: "Dutch Grand Prix",
    circuitName: "Circuit Park Zandvoort",
    country: "Netherlands",
    locality: "Zandvoort",
    round: 0,
    date: "2026-08-23",
    lapDistanceMeters: 4259,
    totalLaps: 72,
    baseLapTimeSeconds: 72.8,
    overtakingDifficulty: "High",
    safetyCarProbability: 0.65,
    topSpeedTrapKmH: 326.5,
    drsZones: 2,
    description: "Old-school seaside rollercoaster featuring 18-degree banked corners at Hugenholtz and Arie Luyendyk.",
    status: "completed",
    turns: 14,
    fullThrottlePercent: 64,
    heavyBrakingZones: 2,
    gearShiftsPerLap: 48,
    keyApexTurns: "Turn 3 Banked / Turn 14 Luyendyk",
    pitLaneDeltaSeconds: 20.8,
    weather: { trackTemp: 29, airTemp: 21, rainProbability: 30, condition: "COASTAL BREEZE" },
    lapRecord: { time: "1:11.097", driver: "L. Hamilton", year: 2021 },
  },
  {
    id: "sepang",
    name: "Sepang International Circuit",
    circuitName: "Sepang International Circuit",
    country: "Malaysia",
    locality: "Kuala Lumpur",
    round: 0,
    date: "2026-10-04",
    lapDistanceMeters: 5543,
    totalLaps: 56,
    baseLapTimeSeconds: 94.0,
    overtakingDifficulty: "Low",
    safetyCarProbability: 0.6,
    topSpeedTrapKmH: 337.5,
    drsZones: 2,
    description: "Fierce tropical heat and humidity testing engine cooling and tyre degradation across two long back-to-back straights.",
    status: "completed",
    turns: 15,
    fullThrottlePercent: 64,
    heavyBrakingZones: 4,
    gearShiftsPerLap: 52,
    keyApexTurns: "Turn 1-2 Complex / Turn 15 Hairpin",
    pitLaneDeltaSeconds: 22.9,
    weather: { trackTemp: 46, airTemp: 33, rainProbability: 60, condition: "TROPICAL HUMID" },
    lapRecord: { time: "1:34.080", driver: "S. Vettel", year: 2017 },
  },
];

/**
 * Parses a race start Date in UTC from YYYY-MM-DD and optional HH:MM:SSZ time.
 */
export function getRaceStartDate(date: string, time?: string): Date {
  const timeStr = time || "14:00:00Z";
  return new Date(`${date}T${timeStr.endsWith("Z") || timeStr.includes("+") ? timeStr : `${timeStr}Z`}`);
}

/**
 * Resolves full weekend-aware real-time status for a Grand Prix:
 * - "completed" (`completed`): official race results published OR main Grand Prix end window has passed
 * - "live" (`race_live`): main Grand Prix race session is currently underway
 * - "live" (`session_live`): Practice, Sprint, or Qualifying session is currently underway
 * - "live" (`weekend_live`): Grand Prix weekend has begun (FP1 started / ongoing), between sessions
 * - "upcoming" (`upcoming`): weekend FP1 has not started yet
 */
export function getGrandPrixWeekendInfo(
  gp: {
    date: string;
    time?: string;
    result?: any;
    status?: GrandPrixStatus;
    weekendSessions?: GrandPrixSessionWindow[];
    firstPracticeDate?: string;
    firstPracticeTime?: string;
  },
  now: Date = new Date()
): GrandPrixWeekendInfo {
  const sessions = [...(gp.weekendSessions || [])].sort(
    (a, b) => new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime()
  );

  // If verified race result is already populated, the GP is completed
  if (gp.result && gp.result.winner) {
    return {
      status: "completed",
      stage: "completed",
      label: "COMPLETED",
      detail: `Winner: ${gp.result.winner}`,
      latestCompletedSession: sessions[sessions.length - 1] || null,
    };
  }

  const startDateTime = getRaceStartDate(gp.date, gp.time);
  if (isNaN(startDateTime.getTime())) {
    const fallbackStatus = gp.status || "upcoming";
    return {
      status: fallbackStatus,
      stage: fallbackStatus === "live" ? "weekend_live" : fallbackStatus,
      label: fallbackStatus === "live" ? "LIVE NOW" : fallbackStatus === "completed" ? "COMPLETED" : "UPCOMING",
      detail: fallbackStatus === "completed" ? "Grand Prix completed" : `Race Date: ${gp.date}`,
    };
  }

  const raceSession = sessions.find((s) => s.name.toLowerCase() === "race");
  const raceStartMs = raceSession
    ? new Date(raceSession.dateStart).getTime()
    : startDateTime.getTime();
  // FIA Race window: lights out + 3.5h for race, cooldown & FIA timing confirmation
  const raceEndMs = Math.max(
    raceStartMs + 3.5 * 60 * 60 * 1000,
    raceSession ? new Date(raceSession.dateEnd).getTime() + 60 * 60 * 1000 : 0
  );

  const currentTime = now.getTime();

  // Check if the main Grand Prix is finished (past race end window)
  if (currentTime > raceEndMs) {
    return {
      status: "completed",
      stage: "completed",
      label: "COMPLETED",
      detail: "Grand Prix concluded • Awaiting final classification",
      latestCompletedSession: raceSession || sessions[sessions.length - 1] || null,
    };
  }

  // Check if any official weekend session is actively live right now
  const activeSession = sessions.find((s) => {
    const sStart = new Date(s.dateStart).getTime();
    const sEnd = new Date(s.dateEnd).getTime();
    return currentTime >= sStart && currentTime <= sEnd;
  });

  const completedSessions = sessions.filter((s) => new Date(s.dateEnd).getTime() < currentTime);
  const nextSession = sessions.find((s) => new Date(s.dateStart).getTime() > currentTime) || null;
  const latestCompletedSession =
    completedSessions.length > 0 ? completedSessions[completedSessions.length - 1] : null;

  if (activeSession) {
    const isRace = activeSession.name.toLowerCase() === "race";
    return {
      status: "live",
      stage: isRace ? "race_live" : "session_live",
      label: isRace ? "LIVE NOW" : `${activeSession.name.toUpperCase()} LIVE`,
      detail: isRace
        ? "Grand Prix race underway under official FIA timing"
        : `${activeSession.name} session in progress`,
      activeSession,
      latestCompletedSession,
      nextSession,
    };
  }

  if (currentTime >= raceStartMs && currentTime <= raceEndMs) {
    return {
      status: "live",
      stage: "race_live",
      label: "LIVE NOW",
      detail: "Grand Prix race in progress",
      activeSession: raceSession || null,
      latestCompletedSession,
      nextSession: null,
    };
  }

  // Determine start of GP weekend (earliest OpenF1 session, Jolpica FP1, or ~53h prior to lights out)
  let weekendStartMs = raceStartMs - 53 * 60 * 60 * 1000;
  if (sessions.length > 0) {
    weekendStartMs = Math.min(weekendStartMs, new Date(sessions[0].dateStart).getTime());
  } else if (gp.firstPracticeDate) {
    const fpStart = getRaceStartDate(gp.firstPracticeDate, gp.firstPracticeTime || "09:30:00Z").getTime();
    if (!isNaN(fpStart)) weekendStartMs = Math.min(weekendStartMs, fpStart);
  }

  if (currentTime >= weekendStartMs && currentTime < raceStartMs) {
    const isSameDayAsRace = now.toISOString().slice(0, 10) === gp.date;
    const qualiDone = completedSessions.some((s) => s.name.toLowerCase() === "qualifying");
    const nextTimeStr = nextSession
      ? new Date(nextSession.dateStart).toISOString().slice(11, 16) + " UTC"
      : `${(gp.time || "14:00:00Z").slice(0, 5)} UTC`;

    const detail = qualiDone
      ? `Qualifying Complete • Race ${isSameDayAsRace ? "today" : gp.date} at ${nextTimeStr}`
      : latestCompletedSession
      ? `${latestCompletedSession.name} Complete • Next: ${nextSession?.name || "Qualifying"} (${nextTimeStr})`
      : `Grand Prix weekend underway • Race ${isSameDayAsRace ? "today" : gp.date} at ${nextTimeStr}`;

    return {
      status: "live",
      stage: "weekend_live",
      label: isSameDayAsRace ? "LIVE • RACE DAY" : "LIVE WEEKEND",
      detail,
      activeSession: null,
      latestCompletedSession,
      nextSession: nextSession || {
        name: "Race",
        type: "Race",
        dateStart: startDateTime.toISOString(),
        dateEnd: new Date(raceEndMs).toISOString(),
      },
    };
  }

  return {
    status: "upcoming",
    stage: "upcoming",
    label: "UPCOMING",
    detail: `Race Date: ${gp.date}`,
    nextSession: nextSession || null,
  };
}

/**
 * Resolves the real-time status of a Grand Prix ("completed", "live", or "upcoming").
 */
export function getGrandPrixStatus(
  gp: {
    date: string;
    time?: string;
    result?: any;
    status?: GrandPrixStatus;
    weekendSessions?: GrandPrixSessionWindow[];
    firstPracticeDate?: string;
    firstPracticeTime?: string;
  },
  now: Date = new Date()
): GrandPrixStatus {
  return getGrandPrixWeekendInfo(gp, now).status;
}

/**
 * Returns the entire Grand Prix list with real-time dynamic statuses, OpenF1 sessions, and live race results.
 * Filters incoming Jolpica races strictly to SEASON_YEAR so previous-season `/current` responses never collide.
 */
export function getDynamicGrandPrixList(
  liveRaces?: any[],
  now: Date = new Date(),
  sessionsByLocation?: Map<string, GrandPrixSessionWindow[]>
): GrandPrixCircuit[] {
  const seasonPrefix = `${SEASON_YEAR}-`;
  const seasonLiveRaces = Array.isArray(liveRaces)
    ? liveRaces.filter(
        (lr) =>
          (!lr.season || Number(lr.season) === SEASON_YEAR) &&
          (!lr.date || String(lr.date).startsWith(seasonPrefix))
      )
    : undefined;

  return GRAND_PRIX_LIST.map((gp) => {
    const liveMatch =
      gp.round > 0
        ? seasonLiveRaces?.find((lr) => lr.round?.toString() === gp.round.toString())
        : undefined;
    const hasLiveResults = liveMatch?.Results && liveMatch.Results.length > 0;

    let result = gp.result;
    if (hasLiveResults) {
      const p1 = liveMatch.Results[0];
      const p2 = liveMatch.Results[1];
      const p3 = liveMatch.Results[2];
      const fl = liveMatch.Results.find((r: any) => r.FastestLap?.rank === "1");

      result = {
        winner: `${p1.Driver.givenName} ${p1.Driver.familyName}`,
        team: p1.Constructor.name,
        winningTime: p1.Time?.time || "Finished",
        p2: p2 ? `${p2.Driver.givenName} ${p2.Driver.familyName} (${p2.Constructor.name})` : gp.result?.p2 || "",
        p3: p3 ? `${p3.Driver.givenName} ${p3.Driver.familyName} (${p3.Constructor.name})` : gp.result?.p3 || "",
        fastestLap: fl ? `${fl.Driver.givenName} ${fl.Driver.familyName} (${fl.FastestLap?.Time?.time || ""})` : gp.result?.fastestLap || "",
      };
    }

    const locKey = (gp.locality || gp.country || gp.name).toLowerCase();
    const rawSessions =
      gp.round > 0
        ? sessionsByLocation?.get(gp.id.toLowerCase()) ||
          sessionsByLocation?.get(locKey) ||
          undefined
        : undefined;

    // Filter OpenF1 sessions to only match this GP's year/week window (prevents testing sessions colliding with Round 1)
    const gpCenterMs = new Date(`${gp.date}T12:00:00Z`).getTime();
    const weekendSessions = rawSessions?.filter((s) => {
      if (!s.dateStart) return false;
      const ms = new Date(s.dateStart).getTime();
      return Math.abs(ms - gpCenterMs) <= 6 * 24 * 60 * 60 * 1000;
    });

    const raceSession = weekendSessions?.find((s) => s.name.toLowerCase() === "race");
    const effectiveDate =
      liveMatch?.date && String(liveMatch.date).startsWith(seasonPrefix)
        ? liveMatch.date
        : raceSession?.dateStart?.startsWith(seasonPrefix)
        ? raceSession.dateStart.slice(0, 10)
        : gp.date;
    const effectiveTime =
      liveMatch?.time ||
      (raceSession?.dateStart && raceSession.dateStart.length >= 19
        ? `${raceSession.dateStart.slice(11, 19)}Z`
        : undefined) ||
      gp.time;

    const weekendInfo = getGrandPrixWeekendInfo(
      {
        date: effectiveDate,
        time: effectiveTime,
        result,
        status: gp.status,
        weekendSessions,
        firstPracticeDate: liveMatch?.FirstPractice?.date,
        firstPracticeTime: liveMatch?.FirstPractice?.time,
      },
      now
    );

    return {
      ...gp,
      date: effectiveDate,
      time: effectiveTime,
      status: weekendInfo.status,
      weekendInfo,
      result,
    };
  });
}

/**
 * Finds the currently active live Grand Prix (if any is taking place right now)
 */
export function findCurrentLiveGrandPrix(
  races?: GrandPrixCircuit[],
  now: Date = new Date()
): GrandPrixCircuit | null {
  const list = races || getDynamicGrandPrixList(undefined, now);
  return list.find((gp) => gp.round > 0 && gp.status === "live") || null;
}

/**
 * Finds the next upcoming Grand Prix on the calendar
 * Returns null if the season is finished (does not fall back to round 1)
 */
export function findNextUpcomingGrandPrix(
  races?: GrandPrixCircuit[],
  now: Date = new Date()
): GrandPrixCircuit | null {
  const list = races || getDynamicGrandPrixList(undefined, now);
  return (
    list.find((gp) => {
      if (gp.round <= 0) return false;
      const timeStr = gp.time || "14:00:00Z";
      const start = new Date(`${gp.date}T${timeStr}`).getTime();
      return start > now.getTime() && gp.status === "upcoming";
    }) || null
  );
}

/**
 * Finds the most recently completed Grand Prix
 */
export function findLatestCompletedGrandPrix(
  races?: GrandPrixCircuit[],
  now: Date = new Date()
): GrandPrixCircuit | null {
  const list = races || getDynamicGrandPrixList(undefined, now);
  const completed = list.filter((gp) => gp.round > 0 && gp.status === "completed");
  return completed.length > 0 ? completed[completed.length - 1] : null;
}

/**
 * Finds the active focus Grand Prix: live weekend first, then latest completed, then next upcoming.
 */
export function findFocusGrandPrix(
  races?: GrandPrixCircuit[],
  now: Date = new Date()
): GrandPrixCircuit {
  const list = (races || getDynamicGrandPrixList(undefined, now)).filter((gp) => gp.round > 0);
  return (
    findCurrentLiveGrandPrix(list, now) ||
    findLatestCompletedGrandPrix(list, now) ||
    findNextUpcomingGrandPrix(list, now) ||
    list[0]
  );
}
