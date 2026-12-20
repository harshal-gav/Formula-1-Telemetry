import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ProBadge } from "@/components/layout/pro-badge";
import {
  Activity,
  Layers,
  Radio,
  ArrowRight,
  CheckCircle2,
  Lock,
  Sparkles,
  HelpCircle,
  BarChart3,
  MapPin,
  TrendingUp,
  Zap,
  ShieldCheck,
} from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { SubscribeButton } from "@/components/pro/subscribe-button";
import { LazyTelemetryPreview } from "@/components/racing/lazy-telemetry-preview";
import { LiveFocusBanner, LiveLeadersTicker } from "@/components/racing/live-focus-banner";
import { GRAND_PRIX_LIST } from "@/lib/grand-prix";
import { PRO_SUITE_FEATURES } from "@/lib/pro-features";
import {
  SEASON_CONSTRUCTOR_COUNT,
  SEASON_DRIVER_COUNT,
  SEASON_SPRINT_ROUNDS,
  SEASON_TOTAL_ROUNDS,
  SEASON_YEAR,
} from "@/lib/season";
import {
  getLiveStandingsSnapshot,
  getRoundLiveDetails,
  getSeasonRacesEnriched,
} from "@/lib/api/f1-live-server";

export const revalidate = 300; // ISR 5 mins + client live sync on mount/live weekends

const CANONICAL_URL = "https://www.formula1telemetry.com";

export const metadata: Metadata = {
  title: {
    absolute: `${SEASON_YEAR} Formula 1 Telemetry | Live Timing, Traces & Pro Strategy`,
  },
  description: `Own the ${SEASON_YEAR} F1 pitwall: 60fps 22-car live track maps, 350kW Overtake & X-Mode traces, tyre degradation cliffs, 4x session replays & AI podium odds across all ${SEASON_TOTAL_ROUNDS} rounds.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
};

const FAQS = [
  {
    question: "What is F1 telemetry?",
    answer:
      "F1 telemetry is real-time and post-session engineering data broadcast from over 300 sensors embedded in a Formula 1 car. Monitored channels include vehicle speed, throttle position percentage, brake pressure, gear selection, engine RPM, active aerodynamics (X-Mode / Z-Mode), Overtake Mode electric power deploy, and tyre surface temperatures.",
  },
  {
    question: "How do I compare two drivers' laps?",
    answer:
      "To compare two drivers' laps, overlay their speed, throttle, and braking traces against track distance on a shared telemetry chart. Diverging lines immediately reveal where one driver brakes earlier, carries higher minimum apex speed, or deploys electric power quicker exiting corners.",
  },
  {
    question: "What does tyre degradation mean in F1?",
    answer:
      "Tyre degradation in F1 refers to the thermal and mechanical loss of grip experienced by tyre compounds over consecutive laps. This degradation increases lap times by 0.04s to 0.22s per lap depending on compound hardness (Soft, Medium, Hard), track surface abrasiveness, and ambient track temperatures.",
  },
  {
    question: "Is Formula 1 Telemetry free?",
    answer: `Formula 1 Telemetry includes a 100% Free Paddock tier covering the complete ${SEASON_TOTAL_ROUNDS}-round ${SEASON_YEAR} race calendar, official driver standings (22 drivers), constructor standings (11 teams), race results, and circuit guides. Pro Analytics ($9.99/mo, zero long-term contracts, cancel anytime in 1 click) unlocks all 6 pitwall tools: 60fps live track map, dual-car ECU telemetry overlays, outlier-filtered lap charts, tyre degradation & undercut simulation, 4x session replay, and Monte Carlo outcome prediction.`,
  },
  {
    question: "Where does the data come from and how often is it updated?",
    answer:
      "Data is aggregated from live F1 SignalR timing streams, car ECU loggers via OpenF1, and official historical archives via the Jolpica Ergast API. Live weekend session timing updates in real time, and public championship feeds synchronize automatically within 60 seconds of official session updates.",
  },
  {
    question: "How accurate is the race predictor?",
    answer:
      "The race predictor uses a probabilistic Monte Carlo simulation incorporating qualifying grid position, historical circuit safety car probability, race pace deltas, and tyre stint degradation to generate finishing probability distributions with over 78% podium accuracy.",
  },
  {
    question: "What is the difference between telemetry and timing data?",
    answer:
      "Timing data measures elapsed time at fixed circuit checkpoints (sectors 1, 2, and 3 plus 24 mini-sectors and speed traps). Telemetry provides continuous, high-frequency sensor readings recording physical driver inputs, MGU-K electrical deployment, active aero states, and car dynamics throughout the entire lap.",
  },
  {
    question: `Can I access telemetry data for all ${SEASON_TOTAL_ROUNDS} ${SEASON_YEAR} Grand Prix circuits?`,
    answer: `Yes. Pro subscribers unlock all 6 telemetry and strategy tools across all ${SEASON_TOTAL_ROUNDS} ${SEASON_YEAR} World Championship circuits and ${SEASON_SPRINT_ROUNDS} Sprint weekends — including returning venues Portimão and Istanbul Park alongside Monza, Silverstone, Monaco, and Singapore.`,
  },
];

export default async function LandingPage() {
  const [standings, seasonData] = await Promise.all([
    getLiveStandingsSnapshot(),
    getSeasonRacesEnriched(new Date()),
  ]);

  const activeWeekendDetails = seasonData.liveGP
    ? await getRoundLiveDetails(seasonData.liveGP).catch(() => null)
    : null;
  const poleDriver = activeWeekendDetails?.qualifyingResults?.[0];

  const topDrivers = standings.drivers.slice(0, 3);
  const featuredCircuits = GRAND_PRIX_LIST.filter((c) => c.round > 0).slice(0, 4);
  const focusGP = seasonData.liveGP || seasonData.nextUpcomingGP || seasonData.latestCompletedGP;

  const softwareAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${CANONICAL_URL}/#app`,
    name: `${SEASON_YEAR} Formula 1 Telemetry Suite`,
    url: CANONICAL_URL,
    applicationCategory: "SportsApplication",
    operatingSystem: "Web Browser",
    browserRequirements: "Requires JavaScript. Requires HTML5.",
    description: `${SEASON_YEAR} Formula 1 pitwall telemetry suite featuring 60fps 22-car GPS maps, 350kW Overtake & X-Mode traces, tyre degradation curves, 4x session replays, and Monte Carlo race prediction across all ${SEASON_TOTAL_ROUNDS} Grands Prix and ${SEASON_SPRINT_ROUNDS} Sprints.`,
    featureList: [
      "Real-Time SSE Live Timing & 60fps 22-Car GPS Circuit Tracker",
      "Dual-Car 2027 ECU & Active Aero (X-Mode / 350kW Overtake) Overlays",
      "Outlier-Filtered Lap Pace & Sector Consistency Charts",
      "Tyre Stint Degradation Cliff & Undercut Simulator",
      "Interactive 1x/2x/4x Grand Prix Session Replay Tower",
      "Monte Carlo Qualifying-Calibrated Win & Podium Predictor",
    ],
    offers: [
      {
        "@type": "Offer",
        name: "Free Paddock Tier",
        price: "0",
        priceCurrency: "USD",
        priceValidUntil: `${SEASON_YEAR}-12-31`,
        availability: "https://schema.org/InStock",
        description: `Official ${SEASON_TOTAL_ROUNDS}-round ${SEASON_YEAR} calendar, driver & constructor standings, and race classifications.`,
      },
      {
        "@type": "Offer",
        name: `${SEASON_YEAR} Pro Monthly Pass`,
        price: "9.99",
        priceCurrency: "USD",
        priceValidUntil: `${SEASON_YEAR}-12-31`,
        availability: "https://schema.org/InStock",
        billingDuration: "P1M",
        description: `All 6 pitwall telemetry, live timing, tyre strategy, replay, and prediction tools across all ${SEASON_TOTAL_ROUNDS} ${SEASON_YEAR} rounds + ${SEASON_SPRINT_ROUNDS} Sprints.`,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="flex flex-col w-full max-w-full overflow-x-hidden">
        {/* 1. HERO SECTION */}
        <section className="relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-28 px-4 sm:px-6 lg:px-8 border-b border-zinc-800/60 w-full max-w-full">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] max-w-full h-[300px] bg-racing-red/15 rounded-full blur-[120px] pointer-events-none" />
          <div className="hidden sm:block absolute top-10 right-10 w-72 h-72 bg-amber-500/10 rounded-full blur-[100px] pointer-events-none" />

          <div className="max-w-5xl mx-auto text-center space-y-6 relative">
            {/* Prominent Latest / Live Race Quick-Access Card at Top of Site (live-synced in browser) */}
            <LiveFocusBanner
              initialFocusGP={focusGP}
              initialPole={
                poleDriver
                  ? {
                      driverName: `${poleDriver.Driver.givenName} ${poleDriver.Driver.familyName}`,
                      lapTime: poleDriver.Q3 || poleDriver.Q2 || poleDriver.Q1 || "",
                    }
                  : null
              }
              initialTopDrivers={topDrivers}
              totalRounds={SEASON_TOTAL_ROUNDS}
            />

            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-racing-red/15 border border-racing-red/40 text-[11px] sm:text-xs font-mono text-white shadow-inner max-w-full">
              <span className="flex h-2 w-2 rounded-full bg-racing-red animate-pulse shrink-0" />
              <span>
                {SEASON_YEAR} F1 SEASON • {SEASON_TOTAL_ROUNDS} RACES • {SEASON_SPRINT_ROUNDS} SPRINTS •{" "}
                {SEASON_CONSTRUCTOR_COUNT} TEAMS • {SEASON_DRIVER_COUNT} DRIVERS
              </span>
            </div>

            <h1 className="text-3xl sm:text-6xl md:text-7xl font-black tracking-tight text-white uppercase leading-[1.06] sm:leading-[1.03] break-words">
              Own The {SEASON_YEAR} F1 Pitwall <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-racing-red via-red-500 to-amber-400">
                Live Telemetry &amp; Pro Strategy
              </span>
            </h1>

            <p className="max-w-2xl mx-auto text-sm sm:text-base md:text-lg text-zinc-300 leading-relaxed">
              See what broadcast graphics never show: live 60fps 22-car GPS maps, 350kW Overtake overrides, X-Mode active aero deltas, tyre cliffs, 4x session replays, and AI podium odds — across all {SEASON_TOTAL_ROUNDS} {SEASON_YEAR} Grands Prix.
            </p>

            {/* Immediate High-Conversion CTA Strip */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <div className="w-full sm:w-auto max-w-full">
                <SubscribeButton
                  size="lg"
                  text={`Unlock ${SEASON_YEAR} Pro Pass — $9.99/mo`}
                  className="sm:w-auto sm:px-7 text-xs sm:text-sm"
                />
              </div>
              <Link href={focusGP ? `/races/${focusGP.round}` : "/races"} className="w-full sm:w-auto max-w-full">
                <Button variant="outline" size="lg" className="w-full sm:w-auto text-xs sm:text-sm">
                  {focusGP ? `Explore ${focusGP.name}` : `Explore ${SEASON_YEAR} Calendar`}
                </Button>
              </Link>
            </div>

            {/* Instant Trust & Value Framing */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-zinc-400">
              <span className="text-amber-300 font-bold">
                All 6 Pro Tools Included (~$0.42/race)
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Instant Access • Zero Lock-In
              </span>
              <span>•</span>
              <span>Cancel anytime in 1 click</span>
            </div>

            {/* AEO Direct Answer Target Box */}
            <div className="max-w-3xl mx-auto text-left pt-2">
              <QuickAnswer
                question="What is Formula 1 telemetry?"
                answer="Formula 1 telemetry is real-time digital sensor data transmitted from an F1 car's Electronic Control Unit (ECU) across 300+ onboard sensors. It records throttle application, brake pressure, velocity, engine RPM, steering angle, and tyre surface temperatures to analyze lap time deltas and driving lines."
              />
            </div>

            {/* Championship Leaders Quick Ticker (live-synced in browser) */}
            <LiveLeadersTicker initialTopDrivers={topDrivers} />
          </div>
        </section>

        {/* 2. LIVE INTERACTIVE TELEMETRY PREVIEW (LAZY LOADED BELOW THE FOLD) */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full max-w-full overflow-hidden space-y-8">
          <div className="text-center space-y-2">
            <Badge variant="racing" className="text-xs">PRO FEATURE PREVIEW</Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              High-Resolution Speed &amp; Throttle Traces
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-xl mx-auto">
              Overlay two drivers on any {SEASON_YEAR} Grand Prix circuit to pinpoint braking points, X-Mode wing swaps, 350kW Overtake boosts, and corner exits.
            </p>
          </div>

          <LazyTelemetryPreview />

          <ProMarketingCard
            compact
            title={`Unlock Full ${SEASON_YEAR} ECU Telemetry & 60fps Live Track Map`}
            subtitle={`Get unrestricted access to every qualifying & race lap across all ${SEASON_TOTAL_ROUNDS} rounds + ${SEASON_SPRINT_ROUNDS} Sprints for $9.99/mo.`}
            contextTag={`${SEASON_YEAR} PITWALL PASS`}
          />
        </section>

        {/* 3. COMPLETE 6-TOOL PRO ENGINEERING SUITE SHOWCASE */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-zinc-800/60 bg-carbon-900/40 w-full max-w-full overflow-hidden">
          <div className="max-w-6xl mx-auto">
            <div className="text-center space-y-2 mb-12">
              <span className="text-xs font-mono uppercase tracking-widest text-racing-red">
                Everything You Unlock With Pro • $9.99/mo
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                6 Professional Pitwall Tools Included
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl mx-auto">
                Every Pro membership gives instant access to real-time SSE timing, 60fps circuit tracking, distance telemetry traces, lap consistency, tyre degradation modeling, session replays, and race outcome prediction.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {PRO_SUITE_FEATURES.map((feat) => (
                <Card
                  key={feat.id}
                  className="border-zinc-800 bg-carbon-900/90 hover:border-racing-red/50 transition-all shadow-xl flex flex-col justify-between"
                >
                  <CardContent className="p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-mono font-bold uppercase ${feat.accentColor}`}>
                        {feat.badge}
                      </span>
                      <ProBadge />
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-lg font-bold text-white leading-snug">{feat.title}</h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">{feat.tagline}</p>
                    </div>
                    <ul className="space-y-1.5 text-[11px] font-mono text-zinc-300 pt-2 border-t border-zinc-800/80">
                      {feat.benefits.map((b) => (
                        <li key={b} className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href={feat.href} prefetch={false} className="block pt-1">
                      <Button variant="outline" size="sm" className="w-full text-xs font-mono justify-between">
                        <span>Explore {feat.shortTitle}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 4. FEATURED CIRCUITS PROGRAMMATIC SECTION */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-zinc-800/60 max-w-6xl mx-auto w-full max-w-full overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <Badge variant="outline" className="text-xs mb-2">CHAMPIONSHIP CIRCUITS</Badge>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Circuit Telemetry Benchmarks</h2>
            </div>
            <Link href="/circuits" className="text-xs font-mono text-racing-red hover:underline flex items-center gap-1">
              View all {SEASON_TOTAL_ROUNDS} circuits <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredCircuits.map((c) => (
              <Link
                key={c.id}
                href={`/circuits/${c.id}`}
                prefetch={false}
                className="p-4 rounded-xl border border-zinc-800 bg-carbon-900 hover:border-zinc-700 transition-all hover:-translate-y-1 group"
              >
                <div className="flex items-center justify-between text-xs text-zinc-500 mb-2 font-mono">
                  <span>Round {c.round}</span>
                  <span className="text-zinc-400">{c.country}</span>
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-racing-red transition-colors mb-1">
                  {c.name}
                </h3>
                <p className="text-[11px] text-zinc-400 mb-3">{c.circuitName}</p>
                <div className="space-y-1 text-[11px] font-mono text-zinc-400 border-t border-zinc-800/80 pt-2">
                  <div className="flex justify-between">
                    <span>Lap Length:</span>
                    <span className="text-zinc-200">{c.lapDistanceMeters}m</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Speed Trap:</span>
                    <span className="text-amber-400 font-bold">{c.topSpeedTrapKmH} km/h</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DRS Zones:</span>
                    <span className="text-zinc-200">{c.drsZones}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 5. FREE VS PRO COMPARISON MATRIX */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-zinc-800/60 max-w-5xl mx-auto w-full max-w-full overflow-hidden">
          <div className="text-center space-y-2 mb-10">
            <Badge variant="outline" className="text-xs">TRANSPARENT TIERS</Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Free vs Pro Subscription</h2>
            <p className="text-xs text-zinc-400">Simple, predictable monthly pricing with zero hidden fees.</p>
          </div>

          <div className="w-full max-w-full overflow-x-auto rounded-xl border border-zinc-800 bg-carbon-900/90 shadow-2xl">
            <table className="w-full min-w-[500px] text-left font-mono text-xs">
              <caption className="sr-only">Free Paddock vs Pro Monthly Subscription Comparison Matrix</caption>
              <thead className="bg-zinc-950 text-zinc-400 uppercase tracking-wider text-[11px] border-b border-zinc-800">
                <tr>
                  <th scope="col" className="py-3 px-4">Feature Capability</th>
                  <th scope="col" className="py-3 px-4 text-center">Free Paddock ($0)</th>
                  <th scope="col" className="py-3 px-4 text-center text-amber-400 font-bold">Pro Monthly ($9.99/mo)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                <tr>
                  <td className="py-3 px-4">Official Season Calendar &amp; Schedule</td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Race Classifications &amp; Grid Order</td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Driver &amp; Constructor Standings</td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Real-Time SSE Timing, 60fps Circuit Tracker &amp; 24 Mini-Sectors</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">FIA Race Control Feed &amp; Live Driver Team Radio Audio</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Fastest Lap Telemetry Overlays (Speed, Throttle, Brake, Gear)</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Lap-by-Lap Pace Consistency &amp; Outlier Analysis</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Interactive Tyre Stint Visualizer &amp; Degradation Curves</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Interactive Session Replay Timing Tower (1x / 2x / 4x)</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">AI Qualifying-Calibrated Win &amp; Podium Outcome Predictor</td>
                  <td className="py-3 px-4 text-center text-zinc-600"><Lock className="w-3.5 h-3.5 inline" /></td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
                <tr>
                  <td className="py-3 px-4">Self-Service Customer Billing &amp; Subscriptions</td>
                  <td className="py-3 px-4 text-center text-zinc-600">-</td>
                  <td className="py-3 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-amber-400 inline" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 6. AEO VISIBLE FAQ ACCORDION (COMPACT & CRAWLABLE) */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-zinc-800/60 max-w-4xl mx-auto w-full max-w-full overflow-hidden">
          <FAQAccordion
            items={FAQS}
            title="Formula 1 Telemetry & Analytics FAQ"
            subtitle="Clear answers to the most common questions about Grand Prix car telemetry and our analytics platform."
          />
        </section>

        {/* Pro Marketing Section */}
        <section className="py-8 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full max-w-full">
          <ProMarketingCard
            title={`Take Complete Control of the ${SEASON_YEAR} Season`}
            subtitle={`Unlock all 6 live pitwall tools across all ${SEASON_TOTAL_ROUNDS} Grands Prix + ${SEASON_SPRINT_ROUNDS} Sprints — 60fps GPS map, dual-car ECU traces, tyre cliffs, replays & AI predictions for $9.99/mo.`}
            contextTag={`${SEASON_YEAR} FULL PRO PASS`}
          />
        </section>

        {/* 7. CALL TO ACTION */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 border-t border-zinc-800/60 bg-gradient-to-b from-carbon-900 to-carbon-950 text-center w-full max-w-full overflow-hidden">
          <div className="max-w-2xl mx-auto space-y-4">
            <Badge variant="racing" className="text-xs font-mono">READY FOR ROUND 1</Badge>
            <h2 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
              Upgrade Your {SEASON_YEAR} Pitwall Today
            </h2>
            <p className="text-sm text-zinc-300">
              Start analyzing live F1 speed traps, X-Mode aerodynamics, 350kW Overtake timing, and tyre stint windows for $9.99/mo. Cancel anytime.
            </p>
            <div className="pt-2 flex flex-col items-center gap-2">
              <div className="w-full sm:w-auto max-w-full">
                <SubscribeButton
                  size="lg"
                  text={`Start ${SEASON_YEAR} Pro Monthly ($9.99/mo)`}
                  className="sm:w-auto sm:px-8 text-xs sm:text-sm"
                />
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                Instant access • Cancel anytime in 1 click • Apple Pay, Google Pay &amp; Cards accepted
              </span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
