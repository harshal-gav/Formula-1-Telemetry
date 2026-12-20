#!/usr/bin/env node
/**
 * Automated LinkedIn Promoter for Formula 1 Telemetry
 * Promotes formula1telemetry.com across BOTH:
 *   1. Personal LinkedIn profile(s) (`urn:li:person:<LINKEDIN_PERSON_ID>`)
 *   2. The Formula 1 Telemetry LinkedIn Company Page (`urn:li:organization:145437498` via REST API
 *      and/or Playwright browser session via `LINKEDIN_AUTH_JSON` / `LINKEDIN_LI_AT`)
 *
 * Usage:
 *   node scripts/post-to-linkedin.mjs --dry-run
 *   node scripts/post-to-linkedin.mjs --short --dry-run
 *   node scripts/post-to-linkedin.mjs --personal-only
 *   node scripts/post-to-linkedin.mjs --company-only
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, ".env"));
loadEnvFile(path.join(ROOT_DIR, ".env.local"));

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const IS_SHORT = args.includes("--short");
const IS_LONG = !IS_SHORT;
const IS_HOURLY = args.includes("--hourly");
const SKIP_COMPANY_PAGES =
  args.includes("--no-company-pages") ||
  args.includes("--personal-only") ||
  process.env.LINKEDIN_TARGET === "personal";
const COMPANY_PAGES_ONLY =
  args.includes("--company-pages-only") ||
  args.includes("--company-only") ||
  process.env.LINKEDIN_TARGET === "company";
const LOOP_ARG_INDEX = args.indexOf("--loop");
const LOOP_INTERVAL_MINUTES = IS_HOURLY
  ? 60
  : LOOP_ARG_INDEX !== -1 && args[LOOP_ARG_INDEX + 1]
    ? Number.parseInt(args[LOOP_ARG_INDEX + 1], 10)
    : null;
const THEME_IDX_ARG = args.indexOf("--theme");
const FORCED_THEME_INDEX =
  THEME_IDX_ARG !== -1 && args[THEME_IDX_ARG + 1] !== undefined
    ? Number.parseInt(args[THEME_IDX_ARG + 1], 10)
    : null;

// ─── Config ──────────────────────────────────────────────────

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const LINKEDIN_ACCESS_TOKEN = process.env.LINKEDIN_ACCESS_TOKEN;
const LINKEDIN_PERSON_ID = process.env.LINKEDIN_PERSON_ID;
const LINKEDIN_ORG_ID = process.env.LINKEDIN_ORG_ID;
const SITE_URL = "https://www.formula1telemetry.com";

// Company pages managed by the LinkedIn account
const COMPANY_PAGES = [
  {
    name: "Formula 1 Telemetry",
    slug: "formula-1-telemetry",
    orgId: "145437498",
    adminUrl: "https://www.linkedin.com/company/145437498/admin/page-posts/published/",
    dashboardUrl: "https://www.linkedin.com/company/145437498/admin/dashboard/",
    feedAdminUrl: "https://www.linkedin.com/company/145437498/admin/feed/",
    adminRootUrl: "https://www.linkedin.com/company/145437498/admin/",
  },
];

const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-flash-latest",
  "gemini-2.5-flash-lite",
  "gemini-2.5-pro",
];

const DEFAULT_HASHTAGS = [
  "#Formula1",
  "#F1",
  "#F1Telemetry",
  "#RaceStrategy",
  "#MotorsportAnalytics",
];

const POST_FORMATS = [
  {
    name: "TV Broadcast Myth vs Pitwall Reality",
    instructions:
      "Open by calling out a specific detail TV broadcasts hide or oversimplify. Contrast what casual viewers see with what real telemetry reveals using 2-3 live 2027 stats, then bridge naturally into how Formula1Telemetry.com Pro exposes that exact edge.",
  },
  {
    name: "Lap-by-Lap Micro-Story",
    instructions:
      "Walk the reader through a gripping single-lap or pit-window moment in 3-4 short punchy paragraphs - braking zone, apex throttle trace, tyre delta, and outcome - then invite them to inspect the same channels in Formula1Telemetry.com Pro.",
  },
  {
    name: "Surprising Numbers Breakdown",
    instructions:
      "Lead with 2 contrasting 2027 numbers from the live championship or circuit speed trap that make an F1 fan stop and double-check. Break down why those numbers happened in 3 crisp points, then bridge to the Pro Pitwall Suite.",
  },
  {
    name: "Contrarian Engineering Hot Take",
    instructions:
      "Open with a bold, defensible motorsport engineering opinion about 2027 pace, Overtake Mode, or pit strategy. Back it up with real telemetry concepts and live 2027 grid/standings data, then ask F1 fans whether they agree in the comments.",
  },
  {
    name: "Head-to-Head Driver & Constructor Duel",
    instructions:
      "Pit two 2027 contenders against each other using their real points/wins/team context. Explain why championship points alone hide where tenths are won on throttle, braking, and tyre wear - and how to inspect the duel live.",
  },
  {
    name: "Pitwall Strategy Dilemma",
    instructions:
      "Put the reader in the race engineer seat facing a tight undercut vs overcut or tyre-cliff decision. Show how real-time mini-sectors, degradation slopes, and Monte Carlo odds settle the call in seconds.",
  },
  {
    name: "Founder / Pitwall Builder Insight",
    instructions:
      "Write from the perspective of building pitwall-grade F1 telemetry for everyday fans - why paying $9.99/month for all 6 pro tools beats guessing from 3 broadcast sectors, highlighting free paddock access as the zero-friction starting point.",
  },
];

const CREATIVE_THEMES = [
  {
    name: "Dual-Car ECU Telemetry Overlays",
    ctaLabel: "Inspect live driver speed, throttle & brake overlays + unlock Pro for $9.99/mo:",
    ctaUrl: `${SITE_URL}/pro/telemetry`,
    hookAngles: [
      "Most F1 overtakes are already won 150 meters before the corner.",
      "Two drivers can set nearly identical lap times and drive the corner completely differently.",
      "Speed traps never tell you who actually won the straight - throttle trace does.",
      "Chasing 0.2s a lap in 2027 comes down to braking meters and exit traction.",
    ],
    angle:
      "Compare any two drivers distance-for-distance across Speed, Throttle %, Brake pressure, Gear shifts, and RPM. Highlight how Pro exposes exact braking-point meter deltas and corner-exit traction.",
  },
  {
    name: "Pitwall Live Timing, 24 Mini-Sectors & 60fps GPS Tracker",
    ctaLabel: "Watch every GP on the 60fps pitwall tracker - unlock Pro for $9.99/mo:",
    ctaUrl: `${SITE_URL}/pro/live-timing`,
    hookAngles: [
      "TV broadcasts show 3 sectors. Real F1 pitwalls watch 24.",
      "By the time the broadcast graphic updates, the undercut window has already closed.",
      "Watching 22 F1 cars at 60fps on a live GPS map changes how you watch Sundays forever.",
      "Purple sector on TV? Half the story is hidden inside the 24 micro-sectors.",
    ],
    angle:
      "Showcase the sub-second Pitwall Live Timing Console: 24 purple/green/yellow mini-sectors per lap, 60fps GPS car tracker, live FIA Race Control messages, and team radio clips.",
  },
  {
    name: "Tyre Degradation Curves & Undercut Strategy",
    ctaLabel: "Model tyre cliffs & undercut windows - unlock the Pro Suite for $9.99/mo:",
    ctaUrl: `${SITE_URL}/pro/strategy`,
    hookAngles: [
      "A 1-lap undercut should not beat a faster car on track - until you see the thermal cliff.",
      "Soft vs Medium vs Hard is rarely about peak grip. It is about seconds lost per lap after lap 12.",
      "Pit walls win Grands Prix three laps before the driver ever enters pit lane.",
      "Fresh air + new rubber beats track position more often than fans think.",
    ],
    angle:
      "Explain fuel-corrected lap decay, Soft/Medium/Hard degradation slope in s/lap, thermal cliffs, and how Pro predicts optimal pit undercut windows.",
  },
  {
    name: "AI Monte Carlo Grand Prix Predictor",
    ctaLabel: "Run live race win & podium simulations - unlock Pro for $9.99/mo:",
    ctaUrl: `${SITE_URL}/pro/predictor`,
    hookAngles: [
      "Qualifying pole does not win half as many races as fans assume when Safety Car odds spike.",
      "Championship tables look backwards. Race strategists simulate Sunday 10,000 times before lights out.",
      "Track overtaking difficulty changes podium math more than raw one-lap pace.",
      "How do you price a Safety Car window into a Sunday win probability?",
    ],
    angle:
      "Highlight the AI Grand Prix Outcome Predictor calibrated on qualifying grids, circuit overtaking factors, and Safety Car history to forecast Win, Podium, and Top-10 odds.",
  },
  {
    name: "Interactive 4x Session Replay Tower",
    ctaLabel: "Replay every lap, pit stop & overtake at 4x speed - unlock Pro for $9.99/mo:",
    ctaUrl: `${SITE_URL}/pro/replay`,
    hookAngles: [
      "You missed the real race-winning move on Lap 19 because the TV director cut to the pit wall.",
      "If you only watch live broadcasts, you miss 80% of midfield strategy battles.",
      "Scrubbing a Grand Prix lap-by-lap at 4x speed exposes every covert pit cycle.",
      "Every overtake starts 5 laps earlier in the interval timing column.",
    ],
    angle:
      "Show how the Interactive Session Replay Tower lets fans scrub any race or qualifying session from Lap 1 to the chequered flag at 1x, 2x, or 4x speed.",
  },
  {
    name: "2027 Driver Showdown & 11-Constructor Pace Gap",
    ctaLabel: "Compare 2027 drivers free & upgrade to full telemetry for $9.99/mo:",
    ctaUrl: `${SITE_URL}/compare`,
    hookAngles: [
      "Look past the points table - 2027 teammate pace gaps tell a wilder story.",
      "With 11 constructors and 22 drivers across 24 rounds in 2027, midfield margins are razor thin.",
      "From Antonelli vs Russell at Mercedes to Bearman vs rookie Camara at Haas, every tenth shows in telemetry.",
      "Active aero X-Mode and the 2027 58/42 hybrid power split changed where cars carry apex speed.",
    ],
    angle:
      "Invite F1 fans to compare any two 2027 drivers or constructors free on Formula1Telemetry.com, then unlock full ECU telemetry overlays and stint pace distributions with Pro.",
  },
  {
    name: "Latest Grand Prix Telemetry & Speed Trap Spotlight",
    ctaLabel: "Dive into the full race breakdown & unlock Pro Telemetry for $9.99/mo:",
    ctaUrl: (ctx) => `${SITE_URL}/races/${ctx.focusRound}`,
    hookAngles: [
      "The final classification hides the real turning point of the weekend.",
      "Over 338 km/h through the speed trap is only half of why a stint works.",
      "One decisive pit window can flip an entire 24-round weekend narrative.",
      "With 10 Sprint weekends and returns to Portimao and Istanbul Park, 2027 race strategy gets relentless.",
    ],
    angle:
      "Spotlight the latest or upcoming 2027 Grand Prix circuit benchmarks, speed traps, winning pace, and how Pro tools unpack the weekend telemetry.",
  },
  {
    name: "All 6 Pitwall Tools for $9.99/Month Offer",
    ctaLabel: "Unlock all 6 Pro Pitwall Tools for $9.99/mo - instant access, cancel anytime:",
    ctaUrl: `${SITE_URL}/pricing`,
    hookAngles: [
      "Watching Formula 1 without telemetry is like reading a stock chart without volume.",
      "Free F1 standings tell you who won. Telemetry shows you how they pulled 0.4s in two corners.",
      "You do not need a paddock pass to see real car telemetry, tyre curves, and 24 mini-sectors.",
      "Built for F1 fans who obsess over braking meters, pit windows, and lap-time deltas.",
    ],
    angle:
      "Directly pitch the value gap between passive TV viewing and unlocking all 6 Pro Pitwall tools for $9.99/month - zero lock-in, cancel anytime, plus $0 Free Paddock access.",
  },
];

// ─── Formula 1 Telemetry Prompt & Content Generation ─────────

async function fetchLiveF1Context() {
  const fallback = {
    season: 2027,
    hasPoints: false,
    hasCompletedRace: false,
    leaderName: "Andrea Kimi Antonelli",
    leaderTeam: "Mercedes",
    leaderPoints: 0,
    leaderWins: 0,
    p2Name: "Max Verstappen",
    p2Team: "Red Bull Racing",
    p2Points: 0,
    p2Wins: 0,
    p3Name: "George Russell",
    p3Team: "Mercedes",
    p3Points: 0,
    p4Name: "Lando Norris",
    p4Team: "McLaren",
    p4Points: 0,
    p1Constructor: "Mercedes",
    p1ConstructorPts: 0,
    p2Constructor: "Ferrari",
    p2ConstructorPts: 0,
    focusRaceName: "Bahrain Grand Prix",
    focusRound: 1,
    focusCircuit: "Bahrain International Circuit",
    focusStatusDetail: "2027 Season Opener Sprint Weekend at Bahrain International Circuit",
    focusTopSpeedKmH: 338.4,
    focusTotalLaps: 57,
    focusLapDistanceMeters: 5412,
    latestWinnerName: null,
    latestWinnerTeam: null,
    latestWinnerRace: null,
    latestWinningTime: null,
    latestFastestLap: null,
  };

  try {
    const res = await fetch(`${SITE_URL}/api/feed/results`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return fallback;
    const data = await res.json();

    const d1 = data?.standings?.drivers?.[0];
    const d2 = data?.standings?.drivers?.[1];
    const d3 = data?.standings?.drivers?.[2];
    const d4 = data?.standings?.drivers?.[3];
    const c1 = data?.standings?.constructors?.[0];
    const c2 = data?.standings?.constructors?.[1];
    const races = Array.isArray(data?.races) ? data.races : [];
    const liveOrUpcoming =
      races.find((r) => r.status === "live") ||
      races.find((r) => r.status === "upcoming") ||
      races[0];
    const completed = races.filter((r) => r.status === "completed" && r.winner);
    const lastCompleted = completed[completed.length - 1];
    const spotlightRace = liveOrUpcoming || lastCompleted;
    const totalRounds = races.length || 24;
    const seasonYear = data?.season || 2027;
    const isSeasonComplete =
      races.length > 0 && completed.length === races.length && spotlightRace?.status === "completed";
    const hasPoints = Number(d1?.points ?? 0) > 0;
    const hasCompletedRace = Boolean(lastCompleted?.winner);

    const seasonStageNote = isSeasonComplete
      ? `${seasonYear} Season Complete - All ${totalRounds} rounds finished - ${c1?.name || fallback.p1Constructor} won Constructors, ${d1?.name || fallback.leaderName} won Drivers`
      : hasCompletedRace
      ? `Round ${spotlightRace?.round || fallback.focusRound} of ${totalRounds} - ${spotlightRace?.weekendLabel || spotlightRace?.status || "ACTIVE"}`
      : `${seasonYear} Season Build-Up - ${totalRounds} rounds, 10 Sprints, Round 1 ${spotlightRace?.name || fallback.focusRaceName} starts March 14`;

    return {
      season: seasonYear,
      seasonStageNote,
      isSeasonComplete,
      hasPoints,
      hasCompletedRace,
      leaderName: d1?.name || fallback.leaderName,
      leaderTeam: d1?.constructor || fallback.leaderTeam,
      leaderPoints: Number(d1?.points ?? fallback.leaderPoints),
      leaderWins: Number(d1?.wins ?? fallback.leaderWins),
      p2Name: d2?.name || fallback.p2Name,
      p2Team: d2?.constructor || fallback.p2Team,
      p2Points: Number(d2?.points ?? fallback.p2Points),
      p2Wins: Number(d2?.wins ?? fallback.p2Wins),
      p3Name: d3?.name || fallback.p3Name,
      p3Team: d3?.constructor || fallback.p3Team,
      p3Points: Number(d3?.points ?? fallback.p3Points),
      p4Name: d4?.name || fallback.p4Name,
      p4Team: d4?.constructor || fallback.p4Team,
      p4Points: Number(d4?.points ?? fallback.p4Points),
      p1Constructor: c1?.name || fallback.p1Constructor,
      p1ConstructorPts: Number(c1?.points ?? fallback.p1ConstructorPts),
      p2Constructor: c2?.name || fallback.p2Constructor,
      p2ConstructorPts: Number(c2?.points ?? fallback.p2ConstructorPts),
      focusRaceName: spotlightRace?.name || fallback.focusRaceName,
      focusRound: spotlightRace?.round || fallback.focusRound,
      focusCircuit: spotlightRace?.circuit || fallback.focusCircuit,
      focusStatusDetail:
        spotlightRace?.weekendDetail ||
        spotlightRace?.circuit ||
        fallback.focusStatusDetail,
      focusTopSpeedKmH: spotlightRace?.topSpeedTrapKmH ?? fallback.focusTopSpeedKmH,
      focusTotalLaps: spotlightRace?.totalLaps ?? fallback.focusTotalLaps,
      focusLapDistanceMeters: spotlightRace?.lapDistanceMeters ?? fallback.focusLapDistanceMeters,
      latestWinnerName: lastCompleted?.winner || null,
      latestWinnerTeam: lastCompleted?.winningTeam || null,
      latestWinnerRace: lastCompleted?.name || null,
      latestWinningTime: lastCompleted?.winningTime || null,
      latestFastestLap: lastCompleted?.fastestLap ? sanitizeForLinkedIn(lastCompleted.fastestLap) : null,
    };
  } catch {
    return {
      ...fallback,
      seasonStageNote: "2027 Season Build-Up - 24 rounds, 10 Sprints, opening at Bahrain International Circuit",
      isSeasonComplete: false,
    };
  }
}

function resolveThemeCtaUrl(theme, f1Context) {
  return typeof theme.ctaUrl === "function" ? theme.ctaUrl(f1Context) : theme.ctaUrl;
}

function buildPrompt(theme, postFormat, hookIdea, f1Context, isLong, randomSalt) {
  const lengthRule = isLong ? "800 to 1050 characters" : "550 to 750 characters";
  const ctaUrl = resolveThemeCtaUrl(theme, f1Context);
  const pointsGap = Math.max(0, Number(f1Context.leaderPoints) - Number(f1Context.p2Points));
  const standingsBlock = f1Context.hasPoints
    ? `- P1 ${f1Context.leaderName} - ${f1Context.leaderTeam}: ${f1Context.leaderPoints} pts, ${f1Context.leaderWins} wins - ${pointsGap} pts ahead of P2
- P2 ${f1Context.p2Name} - ${f1Context.p2Team}: ${f1Context.p2Points} pts, ${f1Context.p2Wins} wins
- P3 ${f1Context.p3Name} - ${f1Context.p3Team}: ${f1Context.p3Points} pts | P4 ${f1Context.p4Name} - ${f1Context.p4Team}: ${f1Context.p4Points} pts
- Constructors: ${f1Context.p1Constructor} ${f1Context.p1ConstructorPts} pts vs ${f1Context.p2Constructor} ${f1Context.p2ConstructorPts} pts`
    : `- Pre-Season Seeded Headliners at 0 pts across 11 teams & 22 drivers: Defending Champion ${f1Context.leaderName} #12 - ${f1Context.leaderTeam}, ${f1Context.p2Name} #3 - ${f1Context.p2Team}, ${f1Context.p3Name} #63 - ${f1Context.p3Team}, ${f1Context.p4Name} #4 - ${f1Context.p4Team}
- Constructors Championship: ${f1Context.p1Constructor} vs ${f1Context.p2Constructor} heading into Bahrain testing Feb 24-27 and Round 1 on Mar 14`;

  const raceBlock = f1Context.hasCompletedRace
    ? `- Latest GP Result: Round ${f1Context.focusRound} ${f1Context.latestWinnerRace} at ${f1Context.focusCircuit} - Winner: ${f1Context.latestWinnerName} - ${f1Context.latestWinnerTeam}, Winning Time: ${f1Context.latestWinningTime}, Speed Trap: ${f1Context.focusTopSpeedKmH} km/h, Fastest Lap: ${f1Context.latestFastestLap}, Distance: ${f1Context.focusTotalLaps} laps`
    : `- Spotlight Round: Round ${f1Context.focusRound} ${f1Context.focusRaceName} at ${f1Context.focusCircuit} - Speed Trap Benchmark: ${f1Context.focusTopSpeedKmH} km/h, Distance: ${f1Context.focusTotalLaps} laps, ${f1Context.focusLapDistanceMeters}m per lap`;

  return `You are a sharp Formula 1 race strategist and SaaS founder writing a punchy, scroll-stopping LinkedIn post for F1 fans, motorsport engineers, and data analysts.

GOAL: Maximize LinkedIn impressions ("See more" clicks + real comments) AND turn curious readers into Formula 1 Telemetry Pro subscribers ($9.99/mo).

VERIFIED LIVE ${f1Context.season} F1 DATA (use ONLY facts from below - NEVER invent fake lap deltas, corner numbers, or unverified driver telemetry claims):
- Championship Status: ${f1Context.seasonStageNote}
${standingsBlock}
${raceBlock}

UNIQUE ANGLE FOR THIS RUN (Variety ID: ${randomSalt} - do not output this number):
- Topic Focus: ${theme.name}
- Product Capability: ${theme.angle}
- Writing Format: ${postFormat.name} - ${postFormat.instructions}
- Hook Inspiration (rewrite freshly in your own words, NEVER copy verbatim): ${hookIdea}

STRICT COPYWRITING & CONVERSION STRUCTURE (${lengthRule} for the body):
1. ABOVE-THE-FOLD HOOK (Lines 1-2, under 160 characters total):
   - Spark instant F1 curiosity or debate so readers tap "See more".
   - NEVER put "Formula1Telemetry.com", URLs, or a sales pitch in Lines 1-2.
2. CRISP INSIGHT BODY (2-4 short paragraphs, 1-2 sentences each):
   - Explain what TV graphics hide and what real telemetry reveals (e.g. speed, throttle %, brake pressure, 24 mini-sectors, s/lap tyre wear, 58/42 hybrid deployment, or 10,000-run Monte Carlo race odds) anchored in the verified ${f1Context.season} numbers above.
   - Match the chosen Writing Format naturally. Do NOT repeat robotic ALL-CAPS bullet templates.
3. PUNCHY PRO BRIDGE (1 short paragraph):
   - Spotlight why fans upgrade on Formula1Telemetry.com: explore ${f1Context.season} standings and 24-round race hubs free, then unlock all 6 Pro Pitwall Tools for $9.99/month - cancel anytime with zero lock-in.
   - Mention only 1-2 hero Pro tools tied directly to today's Topic Focus instead of dumping a long checklist.
4. NATURAL ENGAGEMENT QUESTION (1 line ending with ?):
   - Ask a sharp F1 opinion question matched to the actual Championship Status above so fans reply in comments. Never write cheesy phrases like "Drop a comment below".
5. DO NOT output URLs or hashtags - our publisher appends the single CTA link (${ctaUrl}) and 5 hashtags automatically.

STRICT FORMATTING RULES FOR LINKEDIN API:
- NEVER use parentheses anywhere in post copy. Use dashes - or commas instead. LinkedIn API truncates on parentheses.
- Write "$9.99/month" or "$9.99/mo" (never spell out "dollars").
- NEVER use Markdown like **bold**, *italics*, backticks, [links], or HTML brackets < >.
- Use 3-5 purposeful emojis across the post.
- Keep proper punctuation including question marks ? on questions.
- Output strictly between these exact markers:
===POST_START===
[Post text here]
===POST_END===`;
}

function buildDeterministicFallbackPost(theme, f1Context) {
  const hook = theme.hookAngles[Math.floor(Math.random() * theme.hookAngles.length)];
  const pointsGap = Math.max(0, Number(f1Context.leaderPoints) - Number(f1Context.p2Points));
  const leadParagraph =
    f1Context.hasCompletedRace && f1Context.hasPoints
      ? `Across ${f1Context.season}, ${f1Context.leaderName} holds a ${pointsGap}-point lead on ${f1Context.leaderPoints} pts over ${f1Context.p2Name} at ${f1Context.p2Points} pts, while ${f1Context.latestWinnerName} clocked ${f1Context.focusTopSpeedKmH} km/h in ${f1Context.latestWinnerRace}.`
      : `Heading into the 24-round ${f1Context.season} campaign starting at ${f1Context.focusRaceName}, ${f1Context.leaderName} and ${f1Context.p1Constructor} lead the grid into a 58/42 hybrid era reaching ${f1Context.focusTopSpeedKmH} km/h over ${f1Context.focusTotalLaps} laps.`;

  return `${hook}

${leadParagraph}

TV broadcasts still compress all of that pace into 3 basic sectors and a timing graphic.

Inside Formula 1 Telemetry, you can browse the 24-round calendar, 22-driver comparisons, and all 11 constructors free - then unlock all 6 Pro Pitwall Tools for $9.99/month with instant access and zero lock-in:

- 60fps Live GPS Track Map with 24 purple and green mini-sectors, Race Control & team radio
- Dual-Car ECU Overlays comparing Speed, Throttle %, Brake load & Gear shifts meter by meter
- Soft, Medium & Hard tyre degradation curves, undercut windows, 4x session replay & Monte Carlo win odds

What will decide ${f1Context.season} Sundays most - 350kW Overtake Mode timing or pitwall tyre strategy?`;
}

function stripPostDelimiters(text) {
  return text
    .replace(/^={2,}\s*POST[_\s-]*START[^\n]*\n?/gim, "")
    .replace(/\n?={2,}\s*POST[_\s-]*END[^\n]*$/gim, "")
    .replace(/={2,}\s*POST[_\s-]*(?:START|END)[^\n]*/gi, "")
    .trim();
}

function sanitizeForLinkedIn(text) {
  let safe = stripPostDelimiters(text);
  // Replace Markdown links: [text](url) -> text - url
  safe = safe.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 - $2");
  // Strip characters LinkedIn API rejects or truncates on: * _ ~ < > ` [ ] ( )
  safe = safe.replace(/[*_~<>`[\]()]/g, "");
  safe = safe.replace(/\r/g, "");
  return safe.trim();
}

function enforceLinksAndTags(text, theme, f1Context) {
  const cleaned = text.replace(/https?:\/\/[^\s\n]*/gi, "");

  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const bodyLines = [];
  const extractedTags = [];
  const ctaClean = theme.ctaLabel.toLowerCase().replace(/^[^a-z0-9]+/, "");

  for (const line of lines) {
    if (line.startsWith("#")) {
      const tags = line.match(/#[a-zA-Z0-9_]+/g);
      if (tags) extractedTags.push(...tags);
      continue;
    }
    const lower = line.toLowerCase();
    const cleanHeader = lower.replace(/^[^a-z0-9]+/, "");
    if (
      lower === "formula1telemetry.com" ||
      cleanHeader.startsWith("unlock pro telemetry") ||
      cleanHeader.startsWith(ctaClean.slice(0, 22))
    ) {
      continue;
    }
    bodyLines.push(line);
  }

  if (bodyLines.length === 0) {
    bodyLines.unshift(theme.hookAngles[0]);
  }

  const ctaUrl = resolveThemeCtaUrl(theme, f1Context);
  const linksBlock = `👉 ${theme.ctaLabel}\n${ctaUrl}`;
  const tags = Array.from(new Set([...extractedTags, ...DEFAULT_HASHTAGS])).slice(0, 5);

  return sanitizeForLinkedIn(`${bodyLines.join("\n\n")}\n\n${linksBlock}\n\n${tags.join(" ")}`);
}

async function generatePost(f1Context) {
  const fourHourSlot = Math.floor(Date.now() / (4 * 60 * 60 * 1000));
  const idx =
    FORCED_THEME_INDEX !== null && Number.isFinite(FORCED_THEME_INDEX)
      ? Math.abs(FORCED_THEME_INDEX) % CREATIVE_THEMES.length
      : fourHourSlot % CREATIVE_THEMES.length;
  const theme = CREATIVE_THEMES[idx];
  const postFormat = POST_FORMATS[Math.floor(Math.random() * POST_FORMATS.length)];
  const hookIdea = theme.hookAngles[Math.floor(Math.random() * theme.hookAngles.length)];
  const salt = Math.floor(Math.random() * 900000 + 100000);

  if (!GEMINI_API_KEY) {
    console.log(`ℹ️  GEMINI_API_KEY not set - using live-data F1 template for "${theme.name}".`);
    return enforceLinksAndTags(buildDeterministicFallbackPost(theme, f1Context), theme, f1Context);
  }

  const prompt = buildPrompt(theme, postFormat, hookIdea, f1Context, IS_LONG, salt);

  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(
          `   Trying Gemini ${model} (attempt ${attempt}/2, topic: "${theme.name}", format: "${postFormat.name}")...`
        );
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.95,
                topP: 0.95,
                maxOutputTokens: 4096,
              },
            }),
          }
        );

        if (!res.ok) {
          const errText = await res.text();
          console.warn(`   ⚠️ Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 140)}`);
          if ((res.status === 429 || res.status === 503) && attempt < 2) {
            await new Promise((r) => setTimeout(r, 4000));
            continue;
          }
          break;
        }

        const data = await res.json();
        const candidate = data?.candidates?.[0];
        const finishReason = candidate?.finishReason;
        const rawText = candidate?.content?.parts?.[0]?.text || "";
        let post = rawText.trim();
        const startMatch = post.match(/={2,}\s*POST[_\s-]*START[^\n]*/i);
        if (startMatch) {
          post = post.slice(startMatch.index + startMatch[0].length);
        }
        const endMatch = post.match(/={2,}\s*POST[_\s-]*END[^\n]*/i);
        if (endMatch) {
          post = post.slice(0, endMatch.index);
        }
        post = stripPostDelimiters(post);

        if (finishReason === "MAX_TOKENS") {
          console.warn(`   ⚠️ Gemini ${model} truncated output (MAX_TOKENS); retrying...`);
          continue;
        }

        if (post.length >= 200) {
          return enforceLinksAndTags(post, theme, f1Context);
        }
      } catch (err) {
        console.warn(`   ⚠️ Gemini ${model} error: ${err.message}`);
      }
    }
  }

  console.warn("⚠️ Gemini exhausted - falling back to deterministic 2027 F1 template.");
  return enforceLinksAndTags(buildDeterministicFallbackPost(theme, f1Context), theme, f1Context);
}

// ─── LinkedIn Official REST API Poster ───────────────────────

async function postToLinkedIn(text, authorUrn, accessToken) {
  const safeText = sanitizeForLinkedIn(text);

  const payload = {
    author: authorUrn,
    commentary: safeText,
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };

  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
      "LinkedIn-Version": "202608",
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 201 || res.status === 200) {
    const postId = res.headers.get("x-restli-id") || res.headers.get("x-linkedin-id") || "unknown";
    return { success: true, postId };
  }

  const errBody = await res.text();
  throw new Error(`LinkedIn API error: ${res.status} ${errBody}`);
}

// ─── Playwright Automated Company Page Poster ────────────────

const DEBUG_DIR = path.resolve(__dirname, "../playwright-debug");

function parseStorageState(rawValue) {
  if (!rawValue || typeof rawValue !== "string") {
    throw new Error("Empty storage state");
  }

  const trimmed = rawValue.trim();
  let parsed = null;

  try {
    parsed = JSON.parse(trimmed);
  } catch (jsonErr) {
    // Support base64-encoded JSON secrets in CI
    if (!trimmed.startsWith("{")) {
      try {
        const decoded = Buffer.from(trimmed, "base64").toString("utf8").trim();
        parsed = JSON.parse(decoded);
      } catch {
        throw new Error(`Invalid storageState JSON: ${jsonErr.message}`);
      }
    } else {
      throw new Error(`Invalid storageState JSON: ${jsonErr.message}`);
    }
  }

  if (!parsed || !Array.isArray(parsed.cookies)) {
    throw new Error('Invalid storageState structure: missing "cookies" array');
  }

  const liAtCookies = parsed.cookies.filter(
    (c) => c && c.name === "li_at" && typeof c.domain === "string" && c.domain.includes("linkedin.com")
  );
  const nowSec = Date.now() / 1000;
  const activeLiAt = liAtCookies.some((c) => !c.expires || c.expires <= 0 || c.expires > nowSec);

  return {
    parsed,
    hasLiAt: liAtCookies.length > 0,
    liAtExpired: liAtCookies.length > 0 && !activeLiAt,
  };
}

function buildStorageStateFromLiAt(liAtToken) {
  const expires = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
  return {
    cookies: [
      {
        name: "li_at",
        value: liAtToken.trim(),
        domain: ".www.linkedin.com",
        path: "/",
        expires,
        httpOnly: true,
        secure: true,
        sameSite: "None",
      },
    ],
    origins: [],
  };
}

function hydrateLinkedInAuthSession(options = {}) {
  const authPath = options.authPath || path.resolve(__dirname, "../data/linkedin-auth.json");
  const dataDir = path.dirname(authPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const envAuth =
    options.envAuth !== undefined
      ? options.envAuth
      : process.env.LINKEDIN_AUTH_JSON || process.env.LINKEDIN_AUTH_DATA;
  const envLiAt =
    options.envLiAt !== undefined ? options.envLiAt : process.env.LINKEDIN_LI_AT || "";
  const isCI = options.isCI !== undefined ? options.isCI : process.env.CI === "true";

  if (envAuth && envAuth.trim()) {
    try {
      const inspected = parseStorageState(envAuth);
      if (isCI || !fs.existsSync(authPath)) {
        console.log("💧 Hydrating LinkedIn auth session from environment variable...");
        fs.writeFileSync(authPath, JSON.stringify(inspected.parsed));
      }
      if (!inspected.hasLiAt || inspected.liAtExpired) {
        return {
          authPath,
          valid: false,
          source: "env",
          error: !inspected.hasLiAt
            ? "LINKEDIN_AUTH_JSON does not contain a LinkedIn li_at cookie."
            : "LinkedIn li_at cookie inside LINKEDIN_AUTH_JSON is expired.",
        };
      }
      return { authPath, valid: true, source: "env" };
    } catch (err) {
      return {
        authPath,
        valid: false,
        source: "env",
        error: `Could not parse LINKEDIN_AUTH_JSON: ${err.message}`,
      };
    }
  }

  if (envLiAt && envLiAt.trim()) {
    try {
      const state = buildStorageStateFromLiAt(envLiAt);
      if (isCI || !fs.existsSync(authPath)) {
        console.log("💧 Hydrating LinkedIn auth session from LINKEDIN_LI_AT...");
        fs.writeFileSync(authPath, JSON.stringify(state));
      }
      return { authPath, valid: true, source: "li_at" };
    } catch (err) {
      return {
        authPath,
        valid: false,
        source: "li_at",
        error: `Could not hydrate LINKEDIN_LI_AT: ${err.message}`,
      };
    }
  }

  if (fs.existsSync(authPath)) {
    try {
      const rawFile = fs.readFileSync(authPath, "utf8");
      const inspected = parseStorageState(rawFile);
      if (!inspected.hasLiAt || inspected.liAtExpired) {
        return {
          authPath,
          valid: false,
          source: "file",
          error: !inspected.hasLiAt
            ? "data/linkedin-auth.json does not contain a LinkedIn li_at cookie."
            : "LinkedIn li_at cookie in data/linkedin-auth.json is expired.",
        };
      }
      return { authPath, valid: true, source: "file" };
    } catch (err) {
      return {
        authPath,
        valid: false,
        source: "file",
        error: `Invalid data/linkedin-auth.json: ${err.message}`,
      };
    }
  }

  return {
    authPath,
    valid: false,
    source: "none",
    error: "No LinkedIn session found in LINKEDIN_AUTH_JSON or data/linkedin-auth.json.",
  };
}

function isAuthWallUrl(url) {
  if (!url) return false;
  if (/\/(login|authwall|checkpoint|uas\/login|challenge|check|signup)(\/|\?|$)/i.test(url)) {
    return true;
  }
  return /^https:\/\/(www\.)?linkedin\.com\/?(\?.*)?$/i.test(url);
}

async function resolveStealthUserAgent(browser) {
  if (process.env.LINKEDIN_USER_AGENT) {
    return process.env.LINKEDIN_USER_AGENT.trim();
  }
  const probeContext = await browser.newContext();
  try {
    const probePage = await probeContext.newPage();
    const rawUa = await probePage.evaluate(() => navigator.userAgent);
    return rawUa.replace(/HeadlessChrome\//g, "Chrome/");
  } finally {
    await probeContext.close().catch(() => {});
  }
}

function resolveCompanyPages(excludedOrgIds = new Set()) {
  const pages = [];
  const seenKeys = new Set();

  const addPage = (page) => {
    const dedupeKey = page.orgId || page.slug || page.adminUrl;
    if (seenKeys.has(dedupeKey)) return;
    if (page.orgId && excludedOrgIds.has(String(page.orgId))) return;
    seenKeys.add(dedupeKey);
    pages.push(page);
  };

  const customUrls = (process.env.LINKEDIN_COMPANY_URL || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const url of customUrls) {
    const trimmed = url.replace(/\/+$/, "");
    const match = trimmed.match(/^(https?:\/\/[^/]+\/company\/([^/]+))(\/admin(?:\/.*)?)?$/i);
    const baseUrl = match ? match[1] : trimmed;
    const slugOrId = match ? match[2] : trimmed.split("/").pop();
    const hasAdminSubpath = Boolean(match?.[3] && match[3].length > "/admin".length);
    const known = COMPANY_PAGES.find(
      (p) => p.orgId === slugOrId || p.slug.toLowerCase() === String(slugOrId).toLowerCase()
    );
    const inferredOrgId = /^\d+$/.test(slugOrId) ? slugOrId : known?.orgId || null;

    addPage({
      name: known?.name || `Company Page (${slugOrId})`,
      slug: slugOrId,
      orgId: inferredOrgId,
      adminUrl: hasAdminSubpath ? `${trimmed}/` : `${baseUrl}/admin/page-posts/published/`,
      dashboardUrl: `${baseUrl}/admin/dashboard/`,
      feedAdminUrl: `${baseUrl}/admin/feed/`,
      adminRootUrl: `${baseUrl}/admin/`,
    });
  }

  for (const orgId of parseOrgIds(process.env.LINKEDIN_COMPANY_ORG_IDS || "")) {
    const known = COMPANY_PAGES.find((p) => p.orgId === orgId);
    addPage(
      known || {
        name: `Company Page (${orgId})`,
        slug: orgId,
        orgId,
        adminUrl: `https://www.linkedin.com/company/${orgId}/admin/page-posts/published/`,
        dashboardUrl: `https://www.linkedin.com/company/${orgId}/admin/dashboard/`,
        feedAdminUrl: `https://www.linkedin.com/company/${orgId}/admin/feed/`,
        adminRootUrl: `https://www.linkedin.com/company/${orgId}/admin/`,
      }
    );
  }

  if (pages.length === 0 && customUrls.length === 0) {
    for (const def of COMPANY_PAGES) {
      addPage(def);
    }
  }

  return pages;
}

async function waitForAutoSignInIfNeeded(page, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const currentUrl = page.url();
    if (!/\/(uas\/)?login/i.test(currentUrl)) {
      return;
    }

    const state = await page
      .evaluate(() => {
        const text = (document.body?.innerText || "").toLowerCase();
        const hasPasswordForm = Boolean(
          document.querySelector('input#username, input#password, form[action*="login-submit"]')
        );
        const isAutoSigningIn =
          text.includes("signing you in") ||
          text.includes("remain on this page") ||
          text.includes("cancel sign in");
        return { hasPasswordForm, isAutoSigningIn };
      })
      .catch(() => ({ hasPasswordForm: false, isAutoSigningIn: true }));

    // If an interactive password form is shown (and not the auto-signin screen), fail fast
    if (state.hasPasswordForm && !state.isAutoSigningIn) {
      return;
    }

    await page.waitForTimeout(500);
  }
}

async function assertLinkedInAuthenticated(page, contextLabel) {
  await waitForAutoSignInIfNeeded(page, 15000);
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});

  const currentUrl = page.url();
  if (currentUrl.includes("/checkpoint/") || currentUrl.includes("/challenge")) {
    throw new Error(
      `LinkedIn security checkpoint triggered on ${contextLabel} (${currentUrl}). Re-run \`npm run linkedin:login\` or configure official Community Management API (LINKEDIN_ORG_ID).`
    );
  }

  const hasLoginForm =
    (await page
      .locator('input#username, form[action*="login"], a[href*="/login"]:text-is("Sign in")')
      .count()
      .catch(() => 0)) > 0;
  if (isAuthWallUrl(currentUrl) || hasLoginForm) {
    throw new Error(
      `Session redirected to LinkedIn auth wall (${currentUrl}) while opening ${contextLabel}.`
    );
  }
}

function buildBrowserUserAgent(chromiumVersion, platform = process.platform) {
  if (process.env.LINKEDIN_USER_AGENT) {
    return process.env.LINKEDIN_USER_AGENT.trim();
  }
  const major = String(chromiumVersion || "131").split(".")[0] || "131";
  if (platform === "linux") {
    return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
  }
  if (platform === "win32") {
    return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
  }
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

function parseOrgIds(rawOrgId) {
  if (!rawOrgId || typeof rawOrgId !== "string") return [];
  return Array.from(
    new Set(
      rawOrgId
        .split(/[,\s]+/)
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
}

function parseProxyUrl(rawProxyUrl) {
  if (!rawProxyUrl || typeof rawProxyUrl !== "string" || !rawProxyUrl.trim()) {
    return undefined;
  }
  try {
    const parsed = new URL(rawProxyUrl.trim());
    const proxy = { server: `${parsed.protocol}//${parsed.host}` };
    if (parsed.username) proxy.username = decodeURIComponent(parsed.username);
    if (parsed.password) proxy.password = decodeURIComponent(parsed.password);
    return proxy;
  } catch (err) {
    console.warn(`⚠️ Ignoring invalid LINKEDIN_PROXY_URL: ${err.message}`);
    return undefined;
  }
}

function extractTimezoneFromStorageState(authFile) {
  const envTz = process.env.LINKEDIN_TIMEZONE;
  const candidates = [];
  if (envTz && envTz.trim()) {
    candidates.push(envTz.trim());
  }
  try {
    const state = JSON.parse(fs.readFileSync(authFile, "utf8"));
    const tzCookie = (state.cookies || []).find((c) => c && c.name === "timezone" && c.value);
    if (tzCookie) {
      candidates.push(decodeURIComponent(String(tzCookie.value).trim()));
    }
  } catch {
    // ignore unreadable auth file
  }

  for (const tz of candidates) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return tz;
    } catch {
      // ignore invalid IANA timezone name
    }
  }
  return undefined;
}

async function saveDebugScreenshot(page, fileName, debugDir = DEBUG_DIR) {
  try {
    if (!fs.existsSync(debugDir)) {
      fs.mkdirSync(debugDir, { recursive: true });
    }
    const targetPath = path.join(debugDir, fileName);
    await page.screenshot({ path: targetPath, fullPage: false });
    console.log(`   📸 Saved debug screenshot: ${path.relative(ROOT_DIR, targetPath)}`);
  } catch (err) {
    console.warn(`   ⚠️ Failed to capture debug screenshot (${fileName}): ${err.message}`);
  }
}

async function findVisibleLocator(root, selectors, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const locator = root.locator(selector).first();
      try {
        if (await locator.isVisible()) {
          return locator;
        }
      } catch {
        // Ignore transient detached/navigation errors while polling
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

async function dismissBlockingOverlays(page) {
  const safeDismissSelectors = [
    'button[action-type="ACCEPT"]',
    'button[data-control-name="ga-cookie.consent.accept.v4"]',
    'button:text-is("Accept")',
    'button:text-is("Got it")',
    'button:text-is("Not now")',
  ];

  for (const selector of safeDismissSelectors) {
    try {
      const btn = page.locator(selector).first();
      if (await btn.isVisible()) {
        await btn.click({ timeout: 1500 });
        await page.waitForTimeout(300);
      }
    } catch {
      // ignore non-critical overlays
    }
  }

  // Close non-composer announcement/feedback dialogs that may intercept clicks
  try {
    const dialogs = page.locator('[role="dialog"], .artdeco-modal');
    const count = await dialogs.count();
    for (let i = 0; i < count; i++) {
      const dialog = dialogs.nth(i);
      const isComposer =
        (await dialog.locator('[contenteditable="true"], [role="textbox"], div.ql-editor').count()) > 0;
      if (isComposer) continue;

      const closeBtn = dialog
        .locator('button[aria-label="Dismiss"], button[data-test-modal-close-btn], button[aria-label="Close"]')
        .first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    }
  } catch {
    // ignore non-critical overlays
  }
}

async function clickFirstVisible(locators, timeoutMs = 4000) {
  for (const locator of locators) {
    const candidate = locator.filter({ visible: true }).first();
    try {
      await candidate.waitFor({ state: "visible", timeout: timeoutMs });
      await candidate.click();
      return true;
    } catch {
      // Try next locator
    }
  }
  return false;
}

async function waitForComposerEditor(page, timeoutMs = 9000) {
  const editor = page
    .locator(
      '.share-box-v2__modal div.ql-editor[contenteditable="true"], .share-box-v2__modal div[role="textbox"][contenteditable="true"], [role="dialog"] div.ql-editor[contenteditable="true"], [role="dialog"] div[role="textbox"][contenteditable="true"]'
    )
    .filter({ visible: true })
    .first();

  try {
    await editor.waitFor({ state: "visible", timeout: timeoutMs });
    const modal = editor.locator(
      'xpath=ancestor::*[@role="dialog" or contains(@class, "share-box-v2__modal")][1]'
    );
    const hasModal = (await modal.count().catch(() => 0)) > 0;
    return {
      editor,
      modal: hasModal ? modal : page,
    };
  } catch {
    return null;
  }
}

async function openCompanyPostModal(page, comp, debugDir = DEBUG_DIR) {
  const candidateUrls = Array.from(
    new Set([comp.adminUrl, comp.dashboardUrl, comp.feedAdminUrl, comp.adminRootUrl].filter(Boolean))
  );

  for (const targetUrl of candidateUrls) {
    console.log(`   Navigating to admin view: ${targetUrl}...`);
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 35000 });
    try {
      await assertLinkedInAuthenticated(page, comp.name);
    } catch (authErr) {
      await saveDebugScreenshot(page, `company-${comp.orgId}-auth-wall.png`, debugDir);
      throw authErr;
    }

    const landedUrl = page.url();
    if (!landedUrl.includes("/admin")) {
      console.warn(
        `   ⚠️ Redirected away from /admin to ${landedUrl}. Account may lack Admin role for ${comp.name}.`
      );
    }

    await dismissBlockingOverlays(page);

    // Strategy 1: Direct "Start a post" / "Create a post" trigger on Company Admin page
    const clickedDirect = await clickFirstVisible(
      [
        page.getByRole("button", { name: /^(start|create|share) a post/i }),
        page.locator("button.share-box-feed-entry__trigger"),
        page.locator('[role="button"]:has-text("Start a post"), [role="button"]:has-text("Create a post")'),
      ],
      6000
    );
    if (clickedDirect) {
      console.log("   Clicked direct post trigger, waiting for composer...");
      const composer = await waitForComposerEditor(page, 9000);
      if (composer) return composer;
    }

    // Strategy 2: Sidebar/toolbar "Create" button -> "Start a post" menu item
    const clickedCreate = await clickFirstVisible(
      [
        page.getByRole("button", { name: /^create$/i }),
        page.locator(
          'button:text-is("Create"), a:text-is("Create"), [role="button"]:text-is("Create"), button[aria-label="Create"]'
        ),
      ],
      4000
    );
    if (clickedCreate) {
      console.log('   Clicked "Create" menu button...');
      await page.waitForTimeout(800);

      const immediateComposer = await waitForComposerEditor(page, 2000);
      if (immediateComposer) return immediateComposer;

      const clickedMenuOption = await clickFirstVisible(
        [
          page.getByRole("menuitem", { name: /^(start|create) a post/i }),
          page.getByRole("button", { name: /^(start|create) a post/i }),
          page.locator('[role="dialog"] button:has-text("Start a post"), [role="menu"] :text-is("Start a post")'),
          page.getByText("Start a post", { exact: true }),
          page.getByText("Create a post", { exact: true }),
        ],
        4000
      );
      if (clickedMenuOption) {
        console.log('   Selected "Start a post" from Create menu...');
        const composer = await waitForComposerEditor(page, 9000);
        if (composer) return composer;
      }
    }
  }

  const pageTitle = await page.title().catch(() => "unknown");
  const visibleButtons = await page
    .evaluate(() =>
      Array.from(document.querySelectorAll('button, a[role="button"], [role="button"]'))
        .filter((el) => el.offsetParent !== null)
        .map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " "))
        .filter(Boolean)
        .slice(0, 20)
    )
    .catch(() => []);
  console.warn(`   🔎 Landed URL: ${page.url()} | Title: ${pageTitle}`);
  console.warn(`   🔎 Visible controls: ${JSON.stringify(visibleButtons)}`);
  await saveDebugScreenshot(page, `company-${comp.orgId}-no-composer.png`, debugDir);

  throw new Error(`Could not open post composer on ${comp.name} (landed on ${page.url()}).`);
}

async function enterComposerText(page, editor, cleanText) {
  await editor.click();
  await page.waitForTimeout(300);

  const lines = cleanText.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 0) {
      await page.keyboard.insertText(lines[i]);
    }
    if (i < lines.length - 1) {
      await page.keyboard.press("Enter");
    }
  }
  await page.waitForTimeout(700);

  let enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || "").trim().length);
  if (enteredLength < Math.min(50, cleanText.length)) {
    await editor.fill(cleanText);
    await page.waitForTimeout(700);
    enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || "").trim().length);
  }
  if (enteredLength < Math.min(50, cleanText.length)) {
    throw new Error(`Editor text verification failed (entered ${enteredLength} chars)`);
  }
}

async function postToCompanyPagesWithPlaywright(postText, pages = COMPANY_PAGES, options = {}) {
  const hydration = hydrateLinkedInAuthSession(options);
  const debugDir = options.debugDir || DEBUG_DIR;

  if (!hydration.valid) {
    if (hydration.source === "none") {
      console.log(`ℹ️  Skipping Playwright company page posting: ${hydration.error}`);
      return { successCount: 0, totalPages: pages.length, attempted: false, authFailed: true, reason: hydration.error };
    }
    console.error(`❌ Invalid or expired LinkedIn session: ${hydration.error}`);
    console.error("💡 Refresh your session with `npm run linkedin:login` and update the GitHub Secret LINKEDIN_AUTH_JSON.");
    return { successCount: 0, totalPages: pages.length, attempted: true, authFailed: true, reason: hydration.error };
  }

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    const msg = "Playwright is not installed. Run `npm install playwright` to use browser-session page posting.";
    console.warn(`⚠️  ${msg}`);
    return { successCount: 0, totalPages: pages.length, attempted: true, authFailed: false, reason: msg };
  }

  const authFile = hydration.authPath;

  console.log("\n🎭 Starting Playwright automated company page poster...");
  console.log(`📋 Target Company Pages (${pages.length}):`);
  pages.forEach((p, idx) => console.log(`   ${idx + 1}. ${p.name} (${p.orgId})`));

  // Browser launch mode (headed by default for local reliability, headless in CI or when specified)
  const hasHeadedFlag = args.includes("--headed") || process.env.HEADED === "true";
  const hasHeadlessFlag = args.includes("--headless") || process.env.HEADLESS === "true";
  const isHeadless =
    options.headless !== undefined
      ? options.headless
      : hasHeadlessFlag || (process.env.CI === "true" && !hasHeadedFlag);

  console.log(`🖥️  Browser mode: ${isHeadless ? "HEADLESS" : "HEADED (visible window)"}`);

  const proxyConfig = parseProxyUrl(
    options.proxyUrl !== undefined ? options.proxyUrl : process.env.LINKEDIN_PROXY_URL
  );
  if (proxyConfig) {
    console.log(`🌐 Using Playwright proxy: ${proxyConfig.server}`);
  }

  const browser = await chromium.launch({
    headless: isHeadless,
    slowMo: isHeadless ? 30 : 100,
    ...(proxyConfig ? { proxy: proxyConfig } : {}),
    args: [
      "--disable-blink-features=AutomationControlled",
      ...(isHeadless ? ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] : ["--start-maximized"]),
    ],
  });

  let successCount = 0;
  let authFailed = false;

  try {
    const userAgent = options.userAgent || (await resolveStealthUserAgent(browser));
    const timezoneId = extractTimezoneFromStorageState(authFile);
    const context = await browser.newContext({
      storageState: authFile,
      viewport: isHeadless ? { width: 1280, height: 800 } : null,
      locale: "en-US",
      ...(timezoneId ? { timezoneId } : {}),
      userAgent,
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });

    const page = await context.newPage();

    if (!options.skipFeedWarmup) {
      console.log("🔐 Verifying LinkedIn session on feed...");
      try {
        await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 35000 });
        await assertLinkedInAuthenticated(page, "LinkedIn Feed");
      } catch (feedErr) {
        console.error(`❌ ${feedErr.message}`);
        await saveDebugScreenshot(page, "feed-auth-error.png", debugDir);
        return {
          successCount: 0,
          totalPages: pages.length,
          attempted: true,
          authFailed: true,
          reason: feedErr.message,
        };
      }
    }

    const cleanText = sanitizeForLinkedIn(postText);

    // Post to each company page
    for (let i = 0; i < pages.length; i++) {
      const comp = pages[i];
      console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`🏢 [${i + 1}/${pages.length}] Target Company Page: ${comp.name}`);
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

      if (i > 0 && !options.skipInterPageDelay) {
        console.log("   ⏳ Waiting 12s before posting to next company page to avoid rate limits...");
        await page.waitForTimeout(12000);
      }

      try {
        const { modal, editor } = await openCompanyPostModal(page, comp, debugDir);

        console.log("   Focusing post editor and inserting content...");
        await enterComposerText(page, editor, cleanText);
        await editor
          .evaluate((el) => {
            el.dispatchEvent(new Event("input", { bubbles: true }));
          })
          .catch(() => {});

        const postBtn = modal
          .locator('button.share-actions__primary-action, button[aria-label="Post"]')
          .or(modal.getByRole("button", { name: /^post$/i }))
          .filter({ visible: true })
          .first();
        await postBtn.waitFor({ state: "visible", timeout: 8000 });

        let isPostReady = false;
        for (let attempt = 0; attempt < 16; attempt++) {
          isPostReady = await postBtn
            .evaluate((btn) => !btn.disabled && btn.getAttribute("aria-disabled") !== "true")
            .catch(() => false);
          if (isPostReady) break;
          if (attempt === 5) {
            await page.keyboard.press("Space");
            await page.keyboard.press("Backspace");
          }
          await page.waitForTimeout(500);
        }

        if (!isPostReady) {
          await saveDebugScreenshot(page, `company-${comp.orgId}-post-disabled.png`, debugDir);
          throw new Error(`"Post" button remained disabled after inserting content on ${comp.name}.`);
        }

        const shareApiFailures = [];
        const onResponse = (res) => {
          const req = res.request();
          const url = res.url();
          if (
            req.method() === "POST" &&
            (url.includes("/voyager/api/contentcreation/") ||
              url.includes("/normShares") ||
              url.includes("/ugcPosts")) &&
            res.status() >= 400
          ) {
            shareApiFailures.push(`${res.status()} ${url}`);
          }
        };
        page.on("response", onResponse);

        console.log("   🚀 Submitting post to " + comp.name + "...");
        try {
          await postBtn.click();

          console.log("   ⏳ Waiting for post publication confirmation...");
          let isPublished = false;
          let publishError = null;

          for (let waitStep = 0; waitStep < 50; waitStep++) {
            await page.waitForTimeout(500);

            const editorStillVisible = await editor.isVisible().catch(() => false);
            const feedback = await page
              .evaluate(() => {
                const alerts = Array.from(
                  document.querySelectorAll('.artdeco-toast-item, .artdeco-inline-feedback, [role="alert"]')
                )
                  .map((a) => (a.innerText || "").trim().toLowerCase())
                  .filter(Boolean);
                const hasSuccess = alerts.some(
                  (t) =>
                    t.includes("post successful") ||
                    t.includes("shared") ||
                    t.includes("published") ||
                    t.includes("view post")
                );
                const errorText = alerts.find(
                  (t) =>
                    t.includes("something went wrong") ||
                    t.includes("couldn't share") ||
                    t.includes("failed") ||
                    t.includes("unable to")
                );
                return { hasSuccess, errorText: errorText || null };
              })
              .catch(() => ({ hasSuccess: false, errorText: null }));

            if (feedback.errorText) {
              publishError = feedback.errorText;
              break;
            }

            if (feedback.hasSuccess || !editorStillVisible) {
              isPublished = true;
              break;
            }
          }

          if (publishError) {
            await saveDebugScreenshot(page, `company-${comp.orgId}-publish-error.png`, debugDir);
            throw new Error(`LinkedIn displayed error toast on ${comp.name}: ${publishError}`);
          }

          if (!isPublished) {
            await saveDebugScreenshot(page, `company-${comp.orgId}-publish-timeout.png`, debugDir);
            const errDetails = shareApiFailures.length > 0 ? ` (${shareApiFailures.join("; ")})` : "";
            throw new Error(
              `Composer did not close or publish confirmation timed out on ${comp.name}${errDetails}.`
            );
          }
        } finally {
          page.off("response", onResponse);
        }

        if (shareApiFailures.length > 0) {
          await saveDebugScreenshot(page, `company-${comp.orgId}-share-api-error.png`, debugDir);
          throw new Error(`LinkedIn web share API returned error: ${shareApiFailures.join(", ")}`);
        }

        console.log(`   ✅ Successfully published post to company page "${comp.name}"!`);
        successCount++;
      } catch (err) {
        console.error(`   ❌ Failed to post on "${comp.name}":`, err.message);
        if (err.message.includes("auth wall") || err.message.includes("checkpoint")) {
          authFailed = true;
          break;
        }
        // Attempt to dismiss modal if stuck
        try {
          await page.keyboard.press("Escape");
          const discardBtn = page.locator('button:text-is("Discard"), button:has-text("Discard")').first();
          if (await discardBtn.isVisible().catch(() => false)) {
            await discardBtn.click();
          }
        } catch {
          // Ignore modal cleanup errors
        }
      }
    }

    // Save updated session state
    try {
      await context.storageState({ path: authFile });
    } catch {
      // Ignore storage state write failures
    }
  } finally {
    await browser.close().catch(() => {});
  }

  return { successCount, totalPages: pages.length, attempted: true, authFailed };
}

// ─── Main Execution ──────────────────────────────────────────

async function runSinglePostingCycle() {
  console.log("\n🏎️  Formula 1 Telemetry LinkedIn Auto-Poster Cycle");
  console.log(`⏰ Current Timestamp: ${new Date().toISOString()}`);
  console.log("═".repeat(65));
  if (DRY_RUN) console.log("⚠️  DRY RUN MODE - will not publish to LinkedIn\n");

  const f1Context = await fetchLiveF1Context();
  console.log(
    `📡 Live ${f1Context.season} F1 Context: P1 ${f1Context.leaderName} (${f1Context.leaderPoints} pts) | ${f1Context.focusRaceName} R${f1Context.focusRound}`
  );

  // 1. Generate single post with Gemini AI (or verified F1 fallback template)
  const post = await generatePost(f1Context);

  console.log("\n📄 Generated LinkedIn Post:");
  console.log("─".repeat(65));
  console.log(sanitizeForLinkedIn(post));
  console.log("─".repeat(65));
  console.log(`Length: ${post.length} chars`);

  if (DRY_RUN) {
    console.log("\n✅ LinkedIn DRY RUN complete. Post successfully generated!");
    console.log("\n📋 Configured Target Destinations:");
    if (!COMPANY_PAGES_ONLY && LINKEDIN_ACCESS_TOKEN && (LINKEDIN_PERSON_ID || LINKEDIN_ORG_ID)) {
      console.log("   🔹 LinkedIn REST API targets:");
      if (LINKEDIN_PERSON_ID) console.log(`      - Personal Profile (urn:li:person:${LINKEDIN_PERSON_ID})`);
      for (const orgId of parseOrgIds(LINKEDIN_ORG_ID)) {
        console.log(`      - Organization (urn:li:organization:${orgId})`);
      }
    }
    if (!SKIP_COMPANY_PAGES) {
      const sessionStatus = hydrateLinkedInAuthSession();
      console.log(
        `   🔹 Playwright Company Pages (local session cookie: ${sessionStatus.valid ? "PRESENT" : `MISSING/EXPIRED - ${sessionStatus.error}`}):`
      );
      resolveCompanyPages().forEach((p, idx) => console.log(`      ${idx + 1}. ${p.name} (${p.adminUrl})`));
    }
    return;
  }

  let totalPublished = 0;
  const publishedOrgIds = new Set();

  // 2. Discover and publish to configured LinkedIn REST API accounts
  if (!COMPANY_PAGES_ONLY) {
    const accounts = [];

    // Primary Account
    if (LINKEDIN_ACCESS_TOKEN && (LINKEDIN_PERSON_ID || LINKEDIN_ORG_ID)) {
      accounts.push({
        token: LINKEDIN_ACCESS_TOKEN,
        personId: LINKEDIN_PERSON_ID,
        orgIds: parseOrgIds(LINKEDIN_ORG_ID),
        name: "Primary Account",
      });
    }

    // Additional Accounts (e.g., LINKEDIN_ACCESS_TOKEN_2, _3, etc.)
    let idx = 2;
    while (process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`]) {
      const pId = process.env[`LINKEDIN_PERSON_ID_${idx}`];
      const oIds = parseOrgIds(process.env[`LINKEDIN_ORG_ID_${idx}`]);
      if (pId || oIds.length > 0) {
        accounts.push({
          token: process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`],
          personId: pId,
          orgIds: oIds,
          name: `Account ${idx}`,
        });
      }
      idx++;
    }

    if (accounts.length > 0) {
      console.log(`\n📤 Publishing post via REST API to ${accounts.length} LinkedIn account(s)...`);

      for (const acc of accounts) {
        console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`➡️  Target Account (REST API): ${acc.name}`);
        console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

        const targets = [];
        if (acc.personId) targets.push({ type: "Personal Profile", urn: `urn:li:person:${acc.personId}` });
        for (const orgId of acc.orgIds) {
          targets.push({ type: "Company Page", urn: `urn:li:organization:${orgId}`, orgId });
        }

        for (let i = 0; i < targets.length; i++) {
          const target = targets[i];
          if (i > 0) {
            console.log("   ⏳ Waiting 10s before publishing to next target...");
            await new Promise((r) => setTimeout(r, 10000));
          }

          try {
            console.log(`\n   Posting to ${target.type} (${target.urn})...`);
            const res = await postToLinkedIn(post, target.urn, acc.token);
            console.log(`   ✅ Successfully posted! Post ID: ${res.postId}`);
            totalPublished++;
            if (target.orgId) {
              publishedOrgIds.add(String(target.orgId));
            }
          } catch (err) {
            if (
              err.message.includes("AUTHENTICATION_FAILED") ||
              err.message.includes("RESTRICTED_MEMBER") ||
              err.message.includes("401")
            ) {
              console.warn(`   ⚠️ Authentication failed for ${acc.name} (${target.type}): Account token is expired or restricted.`);
              console.warn(`   💡 Run 'npm run linkedin:auth' to re-authenticate this account.`);
            } else {
              console.error(`   ❌ Failed to post to ${target.type}: ${err.message}`);
            }
          }
        }
      }
    }
  }

  // 3. Publish to remaining Company Pages via Playwright
  let companyPagesFailed = false;
  if (!SKIP_COMPANY_PAGES) {
    const pagesForPlaywright = resolveCompanyPages(publishedOrgIds);
    if (pagesForPlaywright.length > 0) {
      const pwResult = await postToCompanyPagesWithPlaywright(post, pagesForPlaywright);
      totalPublished += pwResult.successCount;
      if (
        pwResult.successCount < pwResult.totalPages &&
        (COMPANY_PAGES_ONLY || process.env.CI === "true" || pwResult.attempted)
      ) {
        companyPagesFailed = true;
      }
    }
  }

  if (companyPagesFailed) {
    console.error("\n❌ Company page posting did not complete for all configured company pages.");
    if (!LOOP_INTERVAL_MINUTES) {
      process.exit(1);
    }
  }

  if (totalPublished > 0) {
    console.log(`\n🎉 Successfully published post to LinkedIn (${totalPublished} destination(s))!`);
  } else {
    console.error("\n❌ No posts were published successfully.");
    if (!LOOP_INTERVAL_MINUTES) {
      process.exit(1);
    }
  }

  console.log("\n✅ LinkedIn posting complete!");
}

async function main() {
  if (LOOP_INTERVAL_MINUTES) {
    console.log(`🔁 Continuous loop mode enabled: running every ${LOOP_INTERVAL_MINUTES} minutes.`);
    while (true) {
      try {
        await runSinglePostingCycle();
      } catch (err) {
        console.error("❌ Cycle encountered an error:", err.message || err);
      }
      const nextTime = new Date(Date.now() + LOOP_INTERVAL_MINUTES * 60 * 1000).toLocaleTimeString();
      console.log(
        `\n⏳ Next cycle will run in ${LOOP_INTERVAL_MINUTES} minutes (at ${nextTime}). Sleeping...`
      );
      await new Promise((r) => setTimeout(r, LOOP_INTERVAL_MINUTES * 60 * 1000));
    }
  } else {
    await runSinglePostingCycle();
  }
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  main().catch((err) => {
    console.error("❌ Fatal error:", err);
    process.exit(1);
  });
}

export {
  COMPANY_PAGES,
  CREATIVE_THEMES,
  POST_FORMATS,
  assertLinkedInAuthenticated,
  buildBrowserUserAgent,
  buildPrompt,
  buildStorageStateFromLiAt,
  enforceLinksAndTags,
  enterComposerText,
  extractTimezoneFromStorageState,
  fetchLiveF1Context,
  findVisibleLocator,
  generatePost,
  hydrateLinkedInAuthSession,
  isAuthWallUrl,
  openCompanyPostModal,
  parseOrgIds,
  parseProxyUrl,
  parseStorageState,
  postToCompanyPagesWithPlaywright,
  resolveCompanyPages,
  resolveStealthUserAgent,
  sanitizeForLinkedIn,
  waitForAutoSignInIfNeeded,
};
