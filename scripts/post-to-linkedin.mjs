#!/usr/bin/env node
/**
 * Automated LinkedIn Promoter for Formula 1 Telemetry
 * Promotes formula1telemetry.com across BOTH:
 *   1. Your personal LinkedIn profile (`urn:li:person:<LINKEDIN_PERSON_ID>`)
 *   2. The Formula 1 Telemetry LinkedIn Company Page (`urn:li:organization:<LINKEDIN_ORG_ID>` via REST API
 *      and/or Playwright browser session via `LINKEDIN_AUTH_JSON` + `LINKEDIN_COMPANY_URL` / `LINKEDIN_ORG_ID`)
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
const PERSONAL_ONLY = args.includes("--personal-only") || process.env.LINKEDIN_TARGET === "personal";
const COMPANY_ONLY = args.includes("--company-only") || process.env.LINKEDIN_TARGET === "company";
const THEME_IDX_ARG = args.indexOf("--theme");
const FORCED_THEME_INDEX =
  THEME_IDX_ARG !== -1 && args[THEME_IDX_ARG + 1] !== undefined
    ? Number.parseInt(args[THEME_IDX_ARG + 1], 10)
    : null;

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const SITE_URL = "https://www.formula1telemetry.com";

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
      "Open by calling out a specific detail TV broadcasts hide or oversimplify. Contrast what casual viewers see with what real telemetry reveals using 2-3 live 2026 stats, then bridge naturally into how Formula1Telemetry.com Pro exposes that exact edge.",
  },
  {
    name: "Lap-by-Lap Micro-Story",
    instructions:
      "Walk the reader through a gripping single-lap or pit-window moment in 3-4 short punchy paragraphs - braking zone, apex throttle trace, tyre delta, and outcome - then invite them to inspect the same channels in Formula1Telemetry.com Pro.",
  },
  {
    name: "Surprising Numbers Breakdown",
    instructions:
      "Lead with 2 contrasting 2026 numbers from the live championship or latest speed trap that make an F1 fan stop and double-check. Break down why those numbers happened in 3 crisp points, then bridge to the Pro Pitwall Suite.",
  },
  {
    name: "Contrarian Engineering Hot Take",
    instructions:
      "Open with a bold, defensible motorsport engineering opinion about 2026 pace, overtaking, or pit strategy. Back it up with real telemetry concepts and live 2026 standings data, then ask F1 fans whether they agree in the comments.",
  },
  {
    name: "Head-to-Head Driver & Constructor Duel",
    instructions:
      "Pit two 2026 contenders against each other using their real points/wins/team context. Explain why championship points alone hide where tenths are won on throttle, braking, and tyre wear - and how to inspect the duel live.",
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
      "Chasing 0.2s a lap in 2026 comes down to braking meters and exit traction.",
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
    name: "2026 Driver Showdown & 11-Constructor Pace Gap",
    ctaLabel: "Compare 2026 drivers free & upgrade to full telemetry for $9.99/mo:",
    ctaUrl: `${SITE_URL}/compare`,
    hookAngles: [
      "Look past the points table - 2026 teammate pace gaps tell a wilder story.",
      "With 11 constructors on the 2026 grid including Audi and Cadillac, midfield margins are razor thin.",
      "Ten wins vs five wins does not capture how close 2026 qualifying pace really is.",
      "Active aero and 50/50 hybrid power split changed where drivers carry apex speed in 2026.",
    ],
    angle:
      "Invite F1 fans to compare any two 2026 drivers or constructors free on Formula1Telemetry.com, then unlock full ECU telemetry overlays and stint pace distributions with Pro.",
  },
  {
    name: "Latest Grand Prix Telemetry & Speed Trap Spotlight",
    ctaLabel: "Dive into the full race breakdown & unlock Pro Telemetry for $9.99/mo:",
    ctaUrl: (ctx) => `${SITE_URL}/races/${ctx.focusRound}`,
    hookAngles: [
      "The final classification hides the real turning point of the weekend.",
      "339 km/h through the speed trap is only half of why that stint worked.",
      "One decisive stint flipped the entire weekend narrative.",
      "Look closely at the winning lap time vs fastest lap delta from the last round.",
    ],
    angle:
      "Spotlight the latest or upcoming 2026 Grand Prix circuit benchmarks, speed traps, winning pace, and how Pro tools unpack the weekend telemetry.",
  },
  {
    name: "All 6 Pitwall Tools for $9.99/Month Offer",
    ctaLabel: "Unlock all 6 Pro Pitwall Tools for $9.99/mo - cancel anytime, 14-day guarantee:",
    ctaUrl: `${SITE_URL}/pricing`,
    hookAngles: [
      "Watching Formula 1 without telemetry is like reading a stock chart without volume.",
      "Free F1 standings tell you who won. Telemetry shows you how they pulled 0.4s in two corners.",
      "You do not need a paddock pass to see real car telemetry, tyre curves, and 24 mini-sectors.",
      "Built for F1 fans who obsess over braking meters, pit windows, and lap-time deltas.",
    ],
    angle:
      "Directly pitch the value gap between passive TV viewing and unlocking all 6 Pro Pitwall tools for $9.99/month - cancel anytime, 14-day refund policy, plus $0 Free Paddock access.",
  },
];

async function fetchLiveF1Context() {
  const fallback = {
    season: 2026,
    leaderName: "Andrea Kimi Antonelli",
    leaderTeam: "Mercedes",
    leaderPoints: 442,
    leaderWins: 10,
    p2Name: "Max Verstappen",
    p2Team: "Red Bull",
    p2Points: 341,
    p2Wins: 5,
    p3Name: "George Russell",
    p3Team: "Mercedes",
    p3Points: 294,
    p4Name: "Lando Norris",
    p4Team: "McLaren",
    p4Points: 284,
    p1Constructor: "Mercedes",
    p1ConstructorPts: 736,
    p2Constructor: "Ferrari",
    p2ConstructorPts: 545,
    focusRaceName: "Abu Dhabi Grand Prix",
    focusRound: 23,
    focusCircuit: "Yas Marina Circuit",
    focusStatusDetail: "2026 Championship Season Finale at Yas Marina Circuit",
    focusTopSpeedKmH: 339,
    focusTotalLaps: 58,
    focusLapDistanceMeters: 5281,
    latestWinnerName: "Max Verstappen",
    latestWinnerTeam: "Red Bull",
    latestWinnerRace: "Abu Dhabi Grand Prix",
    latestWinningTime: "1:27:36.635",
    latestFastestLap: "Max Verstappen - 1:27.335",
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
      races[races.length - 1];
    const completed = races.filter((r) => r.status === "completed" && r.winner);
    const lastCompleted = completed[completed.length - 1];
    const spotlightRace = liveOrUpcoming || lastCompleted;
    const isSeasonComplete =
      races.length > 0 && completed.length === races.length && spotlightRace?.status === "completed";
    const seasonStageNote = isSeasonComplete
      ? `2026 Season Complete - All ${races.length} rounds finished (${c1?.name || fallback.p1Constructor} won Constructors, ${d1?.name || fallback.leaderName} won Drivers)`
      : `Round ${spotlightRace?.round || fallback.focusRound} of ${races.length || 23} (${spotlightRace?.weekendLabel || spotlightRace?.status || "ACTIVE"})`;

    return {
      season: data?.season || 2026,
      seasonStageNote,
      isSeasonComplete,
      leaderName: d1?.name || fallback.leaderName,
      leaderTeam: d1?.constructor || fallback.leaderTeam,
      leaderPoints: d1?.points ?? fallback.leaderPoints,
      leaderWins: d1?.wins ?? fallback.leaderWins,
      p2Name: d2?.name || fallback.p2Name,
      p2Team: d2?.constructor || fallback.p2Team,
      p2Points: d2?.points ?? fallback.p2Points,
      p2Wins: d2?.wins ?? fallback.p2Wins,
      p3Name: d3?.name || fallback.p3Name,
      p3Team: d3?.constructor || fallback.p3Team,
      p3Points: d3?.points ?? fallback.p3Points,
      p4Name: d4?.name || fallback.p4Name,
      p4Team: d4?.constructor || fallback.p4Team,
      p4Points: d4?.points ?? fallback.p4Points,
      p1Constructor: c1?.name || fallback.p1Constructor,
      p1ConstructorPts: c1?.points ?? fallback.p1ConstructorPts,
      p2Constructor: c2?.name || fallback.p2Constructor,
      p2ConstructorPts: c2?.points ?? fallback.p2ConstructorPts,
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
      latestWinnerName: lastCompleted?.winner || fallback.latestWinnerName,
      latestWinnerTeam: lastCompleted?.winningTeam || fallback.latestWinnerTeam,
      latestWinnerRace: lastCompleted?.name || fallback.latestWinnerRace,
      latestWinningTime: lastCompleted?.winningTime || fallback.latestWinningTime,
      latestFastestLap: sanitizeForLinkedIn(lastCompleted?.fastestLap || fallback.latestFastestLap),
    };
  } catch {
    return {
      ...fallback,
      seasonStageNote: "2026 Championship Season Finale at Yas Marina Circuit",
      isSeasonComplete: true,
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

  return `You are a sharp Formula 1 race strategist and SaaS founder writing a punchy, scroll-stopping LinkedIn post for F1 fans, motorsport engineers, and data analysts.

GOAL: Maximize LinkedIn impressions ("See more" clicks + real comments) AND turn curious readers into Formula 1 Telemetry Pro subscribers ($9.99/mo).

VERIFIED LIVE ${f1Context.season} F1 DATA (use ONLY facts from below - NEVER invent fake lap deltas, corner numbers, or unverified driver telemetry claims):
- Championship Status: ${f1Context.seasonStageNote}
- P1 ${f1Context.leaderName} - ${f1Context.leaderTeam}: ${f1Context.leaderPoints} pts, ${f1Context.leaderWins} wins (${pointsGap} pts ahead of P2)
- P2 ${f1Context.p2Name} - ${f1Context.p2Team}: ${f1Context.p2Points} pts, ${f1Context.p2Wins} wins
- P3 ${f1Context.p3Name} - ${f1Context.p3Team}: ${f1Context.p3Points} pts | P4 ${f1Context.p4Name} - ${f1Context.p4Team}: ${f1Context.p4Points} pts
- Constructors: ${f1Context.p1Constructor} ${f1Context.p1ConstructorPts} pts vs ${f1Context.p2Constructor} ${f1Context.p2ConstructorPts} pts
- Latest GP Result: Round ${f1Context.focusRound} ${f1Context.latestWinnerRace} at ${f1Context.focusCircuit} - Winner: ${f1Context.latestWinnerName} - ${f1Context.latestWinnerTeam}, Winning Time: ${f1Context.latestWinningTime}, Speed Trap: ${f1Context.focusTopSpeedKmH} km/h, Fastest Lap: ${f1Context.latestFastestLap}, Distance: ${f1Context.focusTotalLaps} laps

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
   - Explain what TV graphics hide and what real telemetry reveals (e.g. speed, throttle %, brake pressure, 24 mini-sectors, s/lap tyre wear, or 10,000-run Monte Carlo race odds) anchored in the verified ${f1Context.season} numbers above.
   - Match the chosen Writing Format naturally. Do NOT repeat robotic ALL-CAPS bullet templates.
3. PUNCHY PRO BRIDGE (1 short paragraph):
   - Spotlight why fans upgrade on Formula1Telemetry.com: explore 2026 standings and race hubs free, then unlock all 6 Pro Pitwall Tools for $9.99/month - cancel anytime with a 14-day refund guarantee.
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

  return `${hook}

Across ${f1Context.season}, ${f1Context.leaderName} holds a ${pointsGap}-point lead on ${f1Context.leaderPoints} pts over ${f1Context.p2Name} at ${f1Context.p2Points} pts, while ${f1Context.latestWinnerName} clocked ${f1Context.focusTopSpeedKmH} km/h in ${f1Context.latestWinnerRace}.

TV broadcasts still compress all of that pace into 3 basic sectors and a timing graphic.

Inside Formula 1 Telemetry, you can browse the 23-round calendar, driver comparisons, and all 11 constructors free - then unlock all 6 Pro Pitwall Tools for $9.99/month with zero lock-in and a 14-day refund guarantee:

- 60fps Live GPS Track Map with 24 purple and green mini-sectors, Race Control & team radio
- Dual-Car ECU Overlays comparing Speed, Throttle %, Brake load & Gear shifts meter by meter
- Soft, Medium & Hard tyre degradation curves, undercut windows, 4x session replay & Monte Carlo win odds

What decided the last race weekend - pure driver braking confidence or pitwall tyre strategy? Drop your take below.`;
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
  safe = safe.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 - $2");
  safe = safe.replace(/[*_~<>`[\]()]/g, "");
  safe = safe.replace(/\r/g, "");
  return safe.trim();
}

function enforceLinksAndTags(text, theme, f1Context) {
  let cleaned = text.replace(/https?:\/\/[^\s\n]*/gi, "");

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

  console.warn("⚠️ Gemini exhausted - falling back to deterministic 2026 F1 template.");
  return enforceLinksAndTags(buildDeterministicFallbackPost(theme, f1Context), theme, f1Context);
}

async function postToLinkedInRest(text, authorUrn, accessToken) {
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
    const postId = res.headers.get("x-restli-id") || res.headers.get("x-linkedin-id") || "published";
    return { success: true, postId };
  }

  const errBody = await res.text();
  throw new Error(`LinkedIn API HTTP ${res.status}: ${errBody}`);
}

function getConfiguredAccounts() {
  const accounts = [];
  const addAccount = (label, token, personId, orgId) => {
    if (!token || (!personId && !orgId)) return;
    accounts.push({ label, token, personId, orgId });
  };

  addAccount(
    "Primary Account",
    process.env.LINKEDIN_ACCESS_TOKEN,
    process.env.LINKEDIN_PERSON_ID,
    process.env.LINKEDIN_ORG_ID
  );

  let idx = 2;
  while (process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`]) {
    addAccount(
      `Account ${idx}`,
      process.env[`LINKEDIN_ACCESS_TOKEN_${idx}`],
      process.env[`LINKEDIN_PERSON_ID_${idx}`],
      process.env[`LINKEDIN_ORG_ID_${idx}`]
    );
    idx++;
  }

  return accounts;
}

const DEFAULT_COMPANY_PAGES = [
  {
    name: "Formula 1 Telemetry",
    slug: "formula-1-telemetry",
    orgId: "145437498",
    adminUrl: "https://www.linkedin.com/company/145437498/admin/page-posts/published/",
    dashboardUrl: "https://www.linkedin.com/company/145437498/admin/dashboard/",
    feedAdminUrl: "https://www.linkedin.com/company/145437498/admin/feed/",
  },
];

function resolveCompanyPages(excludedOrgIds = new Set()) {
  const pages = [];
  const seenKeys = new Set();

  const addPage = (page) => {
    const dedupeKey = page.orgId || page.slug || page.baseUrl || page.adminUrl;
    if (seenKeys.has(dedupeKey)) return;
    if (page.orgId && excludedOrgIds.has(page.orgId)) return;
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
    const inferredOrgId = /^\d+$/.test(slugOrId)
      ? slugOrId
      : slugOrId.toLowerCase() === "formula-1-telemetry"
        ? "145437498"
        : null;

    addPage({
      name: `Company Page (${slugOrId})`,
      slug: slugOrId,
      orgId: inferredOrgId,
      baseUrl,
      adminUrl: hasAdminSubpath ? `${trimmed}/` : `${baseUrl}/admin/page-posts/published/`,
      dashboardUrl: `${baseUrl}/admin/dashboard/`,
      feedAdminUrl: `${baseUrl}/admin/feed/`,
      adminRootUrl: `${baseUrl}/admin/`,
    });
  }

  const orgIdSources = [
    process.env.LINKEDIN_COMPANY_ORG_IDS,
    process.env.LINKEDIN_ORG_ID,
    process.env.LINKEDIN_ORG_ID_2,
    process.env.LINKEDIN_ORG_ID_3,
  ]
    .filter(Boolean)
    .join(",");

  const orgIds = orgIdSources
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const id of orgIds) {
    addPage({
      name: `Formula 1 Telemetry Page (${id})`,
      slug: id,
      orgId: id,
      baseUrl: `https://www.linkedin.com/company/${id}`,
      adminUrl: `https://www.linkedin.com/company/${id}/admin/page-posts/published/`,
      dashboardUrl: `https://www.linkedin.com/company/${id}/admin/dashboard/`,
      feedAdminUrl: `https://www.linkedin.com/company/${id}/admin/feed/`,
      adminRootUrl: `https://www.linkedin.com/company/${id}/admin/`,
    });
  }

  if (pages.length === 0 && customUrls.length === 0 && orgIds.length === 0) {
    for (const def of DEFAULT_COMPANY_PAGES) {
      addPage({
        ...def,
        baseUrl: `https://www.linkedin.com/company/${def.orgId}`,
        adminRootUrl: `https://www.linkedin.com/company/${def.orgId}/admin/`,
      });
    }
  }

  return pages;
}

function getRawPlaywrightAuthConfig() {
  return {
    envAuth: process.env.LINKEDIN_AUTH_JSON || process.env.LINKEDIN_AUTH_DATA || "",
    envLiAt: process.env.LINKEDIN_LI_AT || "",
    localAuthPath: path.join(ROOT_DIR, "data/linkedin-auth.json"),
  };
}

function hasPlaywrightAuthConfigured() {
  const { envAuth, envLiAt, localAuthPath } = getRawPlaywrightAuthConfig();
  return Boolean(envAuth.trim() || envLiAt.trim() || fs.existsSync(localAuthPath));
}

function filterLinkedInStorageState(state) {
  const cookies = Array.isArray(state?.cookies)
    ? state.cookies.filter(
        (c) => typeof c?.domain === "string" && c.domain.toLowerCase().includes("linkedin.com")
      )
    : [];
  const origins = Array.isArray(state?.origins)
    ? state.origins.filter(
        (o) => typeof o?.origin === "string" && o.origin.toLowerCase().includes("linkedin.com")
      )
    : [];
  return { cookies, origins };
}

function normalizeCookie(cookie) {
  if (!cookie || typeof cookie !== "object") {
    return cookie;
  }
  const normalized = { ...cookie };
  if (normalized.sameSite !== undefined) {
    const lower = String(normalized.sameSite).trim().toLowerCase();
    if (lower === "strict") normalized.sameSite = "Strict";
    else if (lower === "lax" || lower === "unspecified") normalized.sameSite = "Lax";
    else if (lower === "none" || lower === "no_restriction") normalized.sameSite = "None";
  }
  if (normalized.expires === undefined && typeof normalized.expirationDate === "number") {
    normalized.expires = normalized.expirationDate;
  }
  if ("expirationDate" in normalized) {
    delete normalized.expirationDate;
  }
  if (!normalized.path) {
    normalized.path = "/";
  }
  return normalized;
}

function parseAuthStorageState(rawAuth) {
  const trimmed = rawAuth.trim();
  const tryParse = (text) => {
    const parsedRaw = JSON.parse(text);
    const parsed = Array.isArray(parsedRaw) ? { cookies: parsedRaw, origins: [] } : parsedRaw;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.cookies)) {
      throw new Error("Storage state JSON must contain a cookies array");
    }
    const normalized = filterLinkedInStorageState({
      cookies: parsed.cookies.map(normalizeCookie),
      origins: parsed.origins,
    });
    const liAtCookies = normalized.cookies.filter((c) => {
      const val = typeof c?.value === "string" ? c.value.trim() : "";
      return (
        c?.name === "li_at" &&
        val.length > 0 &&
        !/^"?delete me"?$/i.test(val) &&
        typeof c.domain === "string" &&
        c.domain.toLowerCase().includes("linkedin.com")
      );
    });
    if (liAtCookies.length === 0) {
      throw new Error("Auth storage state JSON does not contain an active LinkedIn `li_at` cookie.");
    }
    const nowSec = Date.now() / 1000;
    const activeLiAt = liAtCookies.some((c) => !c.expires || c.expires <= 0 || c.expires > nowSec);
    if (!activeLiAt) {
      throw new Error("LinkedIn `li_at` cookie inside storage state is expired.");
    }
    return normalized;
  };

  try {
    return tryParse(trimmed);
  } catch (jsonErr) {
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
      try {
        const decoded = Buffer.from(trimmed, "base64").toString("utf8");
        return tryParse(decoded);
      } catch {
        // Fall through to throw original error
      }
    }
    throw new Error(`Invalid LINKEDIN_AUTH_JSON format: ${jsonErr.message}`);
  }
}

function buildStorageStateFromLiAt(liAtToken) {
  const cleaned = liAtToken.trim().replace(/^li_at=/i, "").replace(/^["']|["']$/g, "");
  if (!cleaned || /^delete me$/i.test(cleaned)) {
    throw new Error("LINKEDIN_LI_AT is empty or invalid.");
  }
  const expires = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
  return {
    cookies: [
      {
        name: "li_at",
        value: cleaned,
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

function hydrateAuthSession() {
  const { envAuth, envLiAt, localAuthPath } = getRawPlaywrightAuthConfig();

  if (process.env.LINKEDIN_AUTH_JSON?.trim()) {
    return {
      storageState: parseAuthStorageState(envAuth),
      sourceLabel: "LINKEDIN_AUTH_JSON",
      persistPath: null,
    };
  }

  if (process.env.LINKEDIN_AUTH_DATA?.trim()) {
    return {
      storageState: parseAuthStorageState(envAuth),
      sourceLabel: "LINKEDIN_AUTH_DATA",
      persistPath: null,
    };
  }

  if (envLiAt.trim()) {
    return {
      storageState: buildStorageStateFromLiAt(envLiAt),
      sourceLabel: "LINKEDIN_LI_AT",
      persistPath: null,
    };
  }

  if (!fs.existsSync(localAuthPath)) {
    return null;
  }

  return {
    storageState: parseAuthStorageState(fs.readFileSync(localAuthPath, "utf8")),
    sourceLabel: "data/linkedin-auth.json",
    persistPath: localAuthPath,
  };
}

function isValidTimeZone(tz) {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function resolveTimezoneFromState(storageState) {
  const envTz = process.env.LINKEDIN_TIMEZONE?.trim();
  if (isValidTimeZone(envTz)) {
    return envTz;
  }
  const tzCookie = (storageState?.cookies || []).find((c) => c?.name === "timezone" && c?.value);
  const rawVal = tzCookie ? String(tzCookie.value).trim().replace(/^["']|["']$/g, "") : "";
  return isValidTimeZone(rawVal) ? rawVal : undefined;
}

function resolvePlaywrightProxy() {
  const server = (process.env.LINKEDIN_PROXY_SERVER || process.env.PLAYWRIGHT_PROXY_SERVER || "").trim();
  if (!server) return undefined;
  const username = (process.env.LINKEDIN_PROXY_USERNAME || process.env.PLAYWRIGHT_PROXY_USERNAME || "").trim();
  const password = (process.env.LINKEDIN_PROXY_PASSWORD || process.env.PLAYWRIGHT_PROXY_PASSWORD || "").trim();
  return {
    server,
    ...(username ? { username } : {}),
    ...(password ? { password } : {}),
  };
}

async function launchPlaywrightBrowser(chromium, isHeadless, proxy) {
  const needsLinuxSandboxFlags = isHeadless || process.platform === "linux";
  const baseOptions = {
    headless: isHeadless,
    slowMo: isHeadless ? 30 : 80,
    ...(proxy ? { proxy } : {}),
    args: [
      "--disable-blink-features=AutomationControlled",
      ...(needsLinuxSandboxFlags
        ? ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"]
        : []),
    ],
  };

  try {
    return await chromium.launch({ ...baseOptions, channel: "chromium" });
  } catch (err) {
    console.warn(
      `   ⚠️ Could not launch full Chromium channel (${err.message}); falling back to default Playwright Chromium.`
    );
    return await chromium.launch(baseOptions);
  }
}

async function saveDebugScreenshot(page, label) {
  try {
    const debugDir = path.join(ROOT_DIR, "artifacts/linkedin-debug");
    if (!fs.existsSync(debugDir)) {
      fs.mkdirSync(debugDir, { recursive: true });
    }
    const safeLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const outPath = path.join(debugDir, `${safeLabel}-${Date.now()}.png`);
    await page.screenshot({ path: outPath, fullPage: false });
    console.error(`   📸 Saved debug screenshot: ${path.relative(ROOT_DIR, outPath)}`);
  } catch (err) {
    console.warn(`   ⚠️ Could not capture debug screenshot: ${err.message}`);
  }
}

async function resolveStealthUserAgent(browser) {
  const customUa = process.env.LINKEDIN_USER_AGENT?.trim();
  if (customUa) return customUa;

  const probeContext = await browser.newContext();
  try {
    const probePage = await probeContext.newPage();
    const rawUa = await probePage.evaluate(() => navigator.userAgent);
    // Keep Chromium's native User-Agent & Client Hints untouched when not running HeadlessChrome
    if (!/HeadlessChrome\//i.test(rawUa)) {
      return undefined;
    }
    return rawUa.replace(/HeadlessChrome\//g, "Chrome/");
  } finally {
    await probeContext.close().catch(() => {});
  }
}

function isAuthWallUrl(url) {
  if (!url) return false;
  if (/\/(login|authwall|checkpoint|uas\/login|challenge|check|signup)(\/|\?|$)/i.test(url)) {
    return true;
  }
  return /^https:\/\/(www\.)?linkedin\.com\/?(\?.*)?$/i.test(url);
}

async function assertLinkedInAuthenticated(page, contextLabel, options = {}) {
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  const currentUrl = page.url();
  if (currentUrl.includes("/checkpoint/") || currentUrl.includes("/challenge")) {
    throw new Error(
      `LinkedIn security checkpoint triggered on ${contextLabel} (${currentUrl}). Datacenter IPs often trigger verification; re-run \`npm run linkedin:login\` or use official Community Management API (w_organization_social).`
    );
  }
  const hasLoginForm =
    (await page
      .locator('input#username, form[action*="login"], a[href*="/login"]:text-is("Sign in")')
      .count()
      .catch(() => 0)) > 0;
  if (isAuthWallUrl(currentUrl) || hasLoginForm) {
    if (options.feedAuthenticated) {
      throw new Error(
        `LinkedIn authenticated on /feed/ but redirected ${contextLabel} admin route to login (${currentUrl}). LinkedIn frequently blocks Company Page /admin/ access from cloud/datacenter IPs (like GitHub Actions) even with a valid session, or the logged-in account is not an Admin of this page. Post locally (\`npm run linkedin:post -- --company-only\`), use a self-hosted runner, or enable Community Management API (w_organization_social).`
      );
    }
    const isCi = options.isCi ?? Boolean(process.env.GITHUB_ACTIONS || process.env.CI);
    if (isCi) {
      const reasonHint = options.liAtCleared
        ? "LinkedIn's edge cleared `li_at` (`delete me`) and redirected to login"
        : "LinkedIn redirected to login";
      throw new Error(
        `${reasonHint} on ${contextLabel} (${currentUrl}). On GitHub Actions hosted runners, this happens either because LINKEDIN_AUTH_JSON is stale/revoked OR because LinkedIn rejects browser session cookies from cloud/datacenter IPs (Azure). Fix options: (1) enable Community Management API (\`w_organization_social\`) and run \`npm run linkedin:auth -- --org\`, (2) configure a \`self-hosted\` runner via repo var \`LINKEDIN_RUNNER\` or set \`LINKEDIN_PROXY_SERVER\`, or (3) refresh \`npm run linkedin:login\` and update \`LINKEDIN_AUTH_JSON\` / run \`npm run linkedin:post -- --company-only\` locally.`
      );
    }
    throw new Error(
      `LinkedIn Playwright session expired on ${contextLabel} (${currentUrl}). Re-run \`npm run linkedin:login\` and update LINKEDIN_AUTH_JSON.`
    );
  }
}

async function dismissBlockingOverlays(page) {
  const dismissSelectors = [
    'button[action-type="ACCEPT"]',
    'button[data-control-name="ga-cookie.consent.accept.v4"]',
    'button:text-is("Accept")',
    'button:text-is("Got it")',
    'button:text-is("Not now")',
  ];

  for (const selector of dismissSelectors) {
    try {
      const btn = page.locator(selector).first();
      if (await btn.isVisible()) {
        await btn.click({ timeout: 1500 });
        await page.waitForTimeout(300);
      }
    } catch {
      // Ignore non-critical overlays
    }
  }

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
    // Ignore non-critical overlays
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

async function waitForComposerEditor(page, timeoutMs = 8000) {
  const editor = page
    .locator(
      '.share-box-v2__modal div.ql-editor[contenteditable="true"], .share-box-v2__modal div[role="textbox"][contenteditable="true"], [role="dialog"] div.ql-editor[contenteditable="true"], [role="dialog"] div[role="textbox"][contenteditable="true"]'
    )
    .filter({ visible: true })
    .first();

  try {
    await editor.waitFor({ state: "visible", timeout: timeoutMs });
    return editor;
  } catch {
    return null;
  }
}

async function openCompanyPostComposer(page, target, options = {}) {
  const candidateUrls = Array.from(
    new Set([target.adminUrl, target.dashboardUrl, target.feedAdminUrl, target.adminRootUrl].filter(Boolean))
  );

  for (const url of candidateUrls) {
    console.log(`   ↳ Navigating to ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
    await assertLinkedInAuthenticated(page, target.name, {
      feedAuthenticated: Boolean(options.feedAuthenticated),
    });

    const landedUrl = page.url();
    if (!landedUrl.includes("/admin")) {
      console.warn(
        `   ⚠️ Redirected to non-admin URL (${landedUrl}); account may lack Admin permissions on ${target.name}.`
      );
    }

    await dismissBlockingOverlays(page);

    // Strategy 1: Direct "Start a post" / "Create a post" trigger on the Company Admin feed/posts page
    const clickedDirect = await clickFirstVisible(
      [
        page.getByRole("button", { name: /^(start|create|share)(?: a)? post/i }),
        page.locator("button.share-box-feed-entry__trigger"),
        page.locator('[role="button"]:has-text("Start a post"), [role="button"]:has-text("Create a post")'),
      ],
      6000
    );
    if (clickedDirect) {
      const editor = await waitForComposerEditor(page, 8000);
      if (editor) return editor;
    }

    // Strategy 2: "Create" button in Company Admin toolbar/sidebar -> "Start a post" option
    const clickedCreate = await clickFirstVisible(
      [
        page.getByRole("button", { name: /^create$/i }),
        page.locator('button:text-is("Create"), a:text-is("Create"), [role="button"]:text-is("Create"), button[aria-label="Create"]'),
      ],
      4000
    );
    if (clickedCreate) {
      await page.waitForTimeout(800);
      const immediateEditor = await waitForComposerEditor(page, 2000);
      if (immediateEditor) return immediateEditor;

      const clickedMenuOption = await clickFirstVisible(
        [
          page.getByRole("menuitem", { name: /^(start|create)(?: a)? post/i }),
          page.getByRole("button", { name: /^(start|create)(?: a)? post/i }),
          page.locator('[role="dialog"] button:has-text("Start a post"), [role="menu"] :text-is("Start a post")'),
          page.getByText("Start a post", { exact: true }),
          page.getByText("Create a post", { exact: true }),
        ],
        4000
      );
      if (clickedMenuOption) {
        const editor = await waitForComposerEditor(page, 8000);
        if (editor) return editor;
      }
    }
  }

  const visibleControls = await page
    .evaluate(() =>
      Array.from(document.querySelectorAll('button, a[role="button"], [role="button"]'))
        .filter((el) => el.offsetParent !== null)
        .map((el) => (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " "))
        .filter(Boolean)
        .slice(0, 20)
    )
    .catch(() => []);
  console.warn(`   🔎 Visible controls at failure (${page.url()}): ${JSON.stringify(visibleControls)}`);

  throw new Error(
    `Could not open "Start a post" composer on ${target.name} (last URL: ${page.url()})`
  );
}

async function enterComposerText(page, editor, cleanText) {
  await editor.click();
  const lines = cleanText.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 0) {
      await page.keyboard.insertText(lines[i]);
    }
    if (i < lines.length - 1) {
      await page.keyboard.press("Enter");
    }
  }
  await page.waitForTimeout(800);

  let enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || "").trim().length);
  if (enteredLength < Math.min(50, cleanText.length)) {
    await editor.fill(cleanText);
    await page.waitForTimeout(800);
    enteredLength = await editor.evaluate((el) => (el.innerText || el.textContent || "").trim().length);
  }
  if (enteredLength < Math.min(50, cleanText.length)) {
    throw new Error(`Editor text verification failed (entered ${enteredLength} chars)`);
  }
}

async function publishInComposerModal(page, editor, cleanText, targetName, options = {}) {
  const submitTimeoutMs = options.submitTimeoutMs ?? 25000;
  const modal = editor.locator(
    'xpath=ancestor::*[@role="dialog" or contains(@class, "share-box-v2__modal")][1]'
  );

  await enterComposerText(page, editor, cleanText);
  await editor
    .evaluate((el) => el.dispatchEvent(new Event("input", { bubbles: true })))
    .catch(() => {});

  const postBtn = modal
    .locator('button.share-actions__primary-action, button[aria-label="Post"]')
    .or(modal.getByRole("button", { name: /^post$/i }))
    .filter({ visible: true })
    .first();

  await postBtn.waitFor({ state: "visible", timeout: 8000 });

  // Wait up to 8s for Post button to enable (LinkedIn may momentarily disable while fetching link preview)
  let enabled = false;
  for (let w = 0; w < 16; w++) {
    const isEnabled = await postBtn
      .evaluate((btn) => !btn.disabled && btn.getAttribute("aria-disabled") !== "true")
      .catch(() => false);
    if (isEnabled) {
      enabled = true;
      break;
    }
    if (w === 5) {
      await page.keyboard.press("Space");
      await page.keyboard.press("Backspace");
    }
    await page.waitForTimeout(500);
  }
  if (!enabled) {
    throw new Error(`Post button remained disabled for ${targetName}`);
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

  try {
    await postBtn.click();

    const pollIntervalMs = 500;
    const maxSteps = Math.max(1, Math.ceil(submitTimeoutMs / pollIntervalMs));
    let isPublished = false;
    let publishError = null;

    for (let step = 0; step < maxSteps; step++) {
      await page.waitForTimeout(pollIntervalMs);
      const editorVisible = await editor.isVisible().catch(() => false);
      const feedback = await page
        .evaluate(() => {
          const alerts = Array.from(
            document.querySelectorAll(".artdeco-toast-item, .artdeco-inline-feedback, [role=\"alert\"]")
          )
            .map((a) => (a.innerText || "").trim())
            .filter(Boolean);
          const hasSuccess = alerts.some((t) =>
            /(post successful|shared|published|view post)/i.test(t)
          );
          const errorText = alerts.find((t) =>
            /(something went wrong|couldn't share|failed|unable to)/i.test(t)
          );
          return { hasSuccess, errorText: errorText || null };
        })
        .catch(() => ({ hasSuccess: false, errorText: null }));

      if (feedback.errorText) {
        publishError = feedback.errorText;
        break;
      }
      if (feedback.hasSuccess || !editorVisible) {
        isPublished = true;
        break;
      }
    }

    if (publishError) {
      throw new Error(
        `LinkedIn displayed error alert on ${targetName}: ${publishError}`
      );
    }
    if (!isPublished) {
      const details = shareApiFailures.join("; ");
      throw new Error(
        `Post submission did not close composer modal for ${targetName}${details ? ` (${details})` : ""}`
      );
    }
  } finally {
    page.off("response", onResponse);
  }

  if (shareApiFailures.length > 0) {
    throw new Error(`LinkedIn web share API returned error: ${shareApiFailures.join(", ")}`);
  }
}

async function postCompanyPagesWithPlaywright(postText, companyPages) {
  if (companyPages.length === 0) {
    console.log("ℹ️  Skipping Playwright Company Page step: no remaining company pages to publish.");
    return { successCount: 0, failures: [] };
  }

  let authSession;
  try {
    authSession = hydrateAuthSession();
  } catch (err) {
    console.error(`❌ ${err.message}`);
    return { successCount: 0, failures: [err.message] };
  }

  if (!authSession) {
    console.log("ℹ️  Skipping Playwright Company Page step: no LINKEDIN_AUTH_JSON, LINKEDIN_LI_AT, or data/linkedin-auth.json found.");
    return { successCount: 0, failures: [] };
  }

  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    const msg = "Playwright is not installed. Run `npm install playwright` to use browser-session page posting.";
    console.warn(`⚠️  ${msg}`);
    return { successCount: 0, failures: [msg] };
  }

  const hasHeadedFlag = args.includes("--headed") || process.env.HEADED === "true";
  const isHeadless = !hasHeadedFlag;
  const proxy = resolvePlaywrightProxy();
  const timezoneId = resolveTimezoneFromState(authSession.storageState);
  const liAtCookie = authSession.storageState.cookies.find((c) => c?.name === "li_at");
  const liAtExpiresLabel =
    liAtCookie?.expires && liAtCookie.expires > 0
      ? new Date(liAtCookie.expires * 1000).toISOString()
      : "session";

  console.log(
    `🔐 Playwright auth: ${authSession.sourceLabel} (${authSession.storageState.cookies.length} LinkedIn cookies, li_at expires: ${liAtExpiresLabel}${timezoneId ? `, timezone: ${timezoneId}` : ""}${proxy ? ", proxy: enabled" : ""}, mode: ${isHeadless ? "headless" : "headed"})`
  );

  const browser = await launchPlaywrightBrowser(chromium, isHeadless, proxy);

  let successCount = 0;
  const failures = [];
  try {
    const stealthUa = await resolveStealthUserAgent(browser);
    const context = await browser.newContext({
      storageState: authSession.storageState,
      viewport: { width: 1280, height: 800 },
      locale: "en-US",
      ...(timezoneId ? { timezoneId } : {}),
      ...(stealthUa ? { userAgent: stealthUa } : {}),
    });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });

    const page = await context.newPage();

    let feedAuthenticated = false;
    try {
      await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded", timeout: 30000 });
      const activeCookies = await context.cookies("https://www.linkedin.com").catch(() => []);
      const liAtStillPresent = activeCookies.some(
        (c) => c?.name === "li_at" && c?.value && !/^"?delete me"?$/i.test(c.value.trim())
      );
      await assertLinkedInAuthenticated(page, "LinkedIn Feed", {
        liAtCleared: !liAtStillPresent,
      });
      feedAuthenticated = true;
    } catch (err) {
      console.error(`❌ ${err.message}`);
      await saveDebugScreenshot(page, "feed-auth-failed");
      failures.push(err.message);
      return { successCount: 0, failures };
    }

    const cleanText = sanitizeForLinkedIn(postText);

    for (let i = 0; i < companyPages.length; i++) {
      const target = companyPages[i];
      if (i > 0) await page.waitForTimeout(10000);
      try {
        console.log(`\n🏢 Posting via Playwright to ${target.name}...`);
        const editor = await openCompanyPostComposer(page, target, { feedAuthenticated });
        await publishInComposerModal(page, editor, cleanText, target.name);
        console.log(`   ✅ Published to ${target.name}`);
        successCount++;
      } catch (err) {
        const msg = `${target.name}: ${err.message}`;
        console.error(`   ❌ Failed ${msg}`);
        await saveDebugScreenshot(page, `company-${target.slug || i}`);
        failures.push(msg);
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

    if (authSession.persistPath && successCount > 0) {
      const updatedState = filterLinkedInStorageState(await context.storageState());
      fs.writeFileSync(authSession.persistPath, JSON.stringify(updatedState));
    }
  } finally {
    await browser.close().catch(() => {});
  }

  return { successCount, failures };
}

function isMissingOrganizationPermissionError(err) {
  const msg = err?.message || String(err || "");
  return (
    msg.includes("403") ||
    msg.includes("ACCESS_DENIED") ||
    msg.includes("Organization Or Events permissions") ||
    (msg.includes("400") && /organization/i.test(msg) && /permission/i.test(msg))
  );
}

async function main() {
  console.log(`\n🏎️  Formula 1 Telemetry LinkedIn Auto-Poster (${new Date().toISOString()})`);
  console.log("═".repeat(65));

  const f1Context = await fetchLiveF1Context();
  console.log(
    `📡 Live 2026 F1 Context: P1 ${f1Context.leaderName} (${f1Context.leaderPoints} pts) | ${f1Context.focusRaceName} R${f1Context.focusRound}`
  );

  const postText = await generatePost(f1Context);
  console.log("\n📄 Generated LinkedIn Post:");
  console.log("─".repeat(65));
  console.log(postText);
  console.log("─".repeat(65));
  console.log(`Length: ${postText.length} chars`);

  const accounts = getConfiguredAccounts();
  const companyPages = resolveCompanyPages();
  const hasAuthJson = hasPlaywrightAuthConfigured();
  const hasConfiguredOrgId = accounts.some((acc) => Boolean(acc.orgId));

  if (DRY_RUN) {
    console.log("\n✅ DRY RUN COMPLETE (nothing published).");
    console.log("Configured Targets:");
    if (!COMPANY_ONLY) {
      for (const acc of accounts) {
        if (acc.personId) console.log(`  • Personal Profile REST (${acc.label}): urn:li:person:${acc.personId}`);
      }
    }
    if (!PERSONAL_ONLY) {
      for (const acc of accounts) {
        if (acc.orgId) {
          for (const oid of acc.orgId.split(",").map((s) => s.trim()).filter(Boolean)) {
            console.log(`  • Company Page REST (${acc.label}): urn:li:organization:${oid}`);
          }
        }
      }
      if (hasAuthJson && companyPages.length > 0) {
        let sessionStatus = "PRESENT";
        try {
          const session = hydrateAuthSession();
          if (session) {
            sessionStatus = `PRESENT via ${session.sourceLabel}`;
          }
        } catch (err) {
          sessionStatus = `INVALID/EXPIRED (${err.message})`;
        }
        for (const p of companyPages) {
          console.log(`  • Company Page Playwright (${sessionStatus}): ${p.name} (${p.adminUrl})`);
        }
      }
    }
    if (accounts.length === 0 && !hasAuthJson) {
      console.log("  ⚠️ No LinkedIn credentials found yet. Add LINKEDIN_ACCESS_TOKEN / LINKEDIN_PERSON_ID / LINKEDIN_ORG_ID (or LINKEDIN_AUTH_JSON) to .env or GitHub Secrets.");
    }
    return;
  }

  let personalPublished = 0;
  let companyPublished = 0;
  const publishedOrgIds = new Set();
  const companyErrors = [];

  for (const acc of accounts) {
    const targets = [];
    if (!COMPANY_ONLY && acc.personId) {
      targets.push({ label: `${acc.label} Personal Profile`, urn: `urn:li:person:${acc.personId}`, orgId: null });
    }
    if (!PERSONAL_ONLY && acc.orgId) {
      for (const oid of acc.orgId.split(",").map((s) => s.trim()).filter(Boolean)) {
        if (!publishedOrgIds.has(oid)) {
          targets.push({ label: `${acc.label} Formula 1 Telemetry Page`, urn: `urn:li:organization:${oid}`, orgId: oid });
        }
      }
    }

    let orgPermissionDeniedForAccount = false;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (target.orgId && (publishedOrgIds.has(target.orgId) || orgPermissionDeniedForAccount)) continue;
      if (i > 0) await new Promise((r) => setTimeout(r, 8000));
      try {
        console.log(`\n📤 Posting via LinkedIn REST API to ${target.label} (${target.urn})...`);
        const res = await postToLinkedInRest(postText, target.urn, acc.token);
        console.log(`   ✅ Published! Post ID: ${res.postId}`);
        if (target.orgId) {
          companyPublished++;
          publishedOrgIds.add(target.orgId);
        } else {
          personalPublished++;
        }
      } catch (err) {
        const isMissingOrgScope = Boolean(target.orgId && isMissingOrganizationPermissionError(err));
        if (isMissingOrgScope) {
          orgPermissionDeniedForAccount = true;
          if (hasAuthJson) {
            console.warn(
              `   ⚠️ REST publish skipped for ${target.label}: OAuth token lacks w_organization_social (Community Management API). Falling back to Playwright browser session.`
            );
          } else {
            console.warn(
              `   ⚠️ REST publish denied for ${target.label}: OAuth token lacks w_organization_social (Community Management API). Authorize with ?org=1 / \`npm run linkedin:auth -- --org\` once approved, or configure LINKEDIN_AUTH_JSON.`
            );
          }
        } else {
          console.error(`   ❌ REST publish failed for ${target.label}: ${err.message}`);
        }
        if (target.orgId) {
          companyErrors.push(
            isMissingOrgScope
              ? `${target.label}: REST token lacks w_organization_social (Community Management API).`
              : `${target.label}: ${err.message}`
          );
        }
      }
    }
  }

  // Publish any remaining Company Pages via Playwright when browser session auth is configured
  const remainingCompanyPages = resolveCompanyPages(publishedOrgIds);
  if (!PERSONAL_ONLY && hasAuthJson && remainingCompanyPages.length > 0) {
    const pwResult = await postCompanyPagesWithPlaywright(postText, remainingCompanyPages);
    companyPublished += pwResult.successCount;
    companyErrors.push(...pwResult.failures);
  }

  const totalPublished = personalPublished + companyPublished;
  const companyTargeted = !PERSONAL_ONLY && (hasAuthJson || hasConfiguredOrgId || COMPANY_ONLY);

  if (totalPublished === 0) {
    console.error("\n❌ No LinkedIn posts were published. Check secrets/tokens.");
    process.exit(1);
  }

  if (companyTargeted && companyPublished === 0) {
    console.error(
      `\n❌ Company Page publishing failed (0 company posts published; ${personalPublished} personal post(s) succeeded).`
    );
    if (companyErrors.length > 0) {
      console.error("   Details:");
      for (const err of companyErrors) {
        console.error(`   - ${err}`);
      }
    }
    process.exit(1);
  }

  console.log(
    `\n🎉 Successfully published to ${totalPublished} LinkedIn destination(s) (${personalPublished} personal, ${companyPublished} company)!`
  );
}

export {
  assertLinkedInAuthenticated,
  buildStorageStateFromLiAt,
  filterLinkedInStorageState,
  hydrateAuthSession,
  isMissingOrganizationPermissionError,
  launchPlaywrightBrowser,
  openCompanyPostComposer,
  parseAuthStorageState,
  publishInComposerModal,
  resolveCompanyPages,
  resolvePlaywrightProxy,
  resolveStealthUserAgent,
  resolveTimezoneFromState,
  sanitizeForLinkedIn,
};

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  main().catch((err) => {
    console.error("❌ Fatal error:", err);
    process.exit(1);
  });
}
