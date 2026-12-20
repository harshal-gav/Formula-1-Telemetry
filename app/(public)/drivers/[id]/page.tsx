import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  User,
  ArrowLeft,
  Trophy,
  Activity,
  Gauge,
  Zap,
  Award,
  Layers,
  Flag,
  Shield,
  HelpCircle,
} from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { PRO_DRIVERS, ProDriver, RETIRED_OR_RESERVE_2026_SLUGS } from "@/lib/drivers";
import { getLiveStandingsSnapshot, matchDriverProfile } from "@/lib/api/f1-live-server";
import { SEASON_TOTAL_ROUNDS, SEASON_YEAR, hasSeasonPointsStarted } from "@/lib/season";
import { getTeamColor } from "@/lib/utils";

export const revalidate = 900; // ISR 15 mins

export function generateStaticParams() {
  return PRO_DRIVERS.map((d) => ({ id: d.id }));
}

const CANONICAL_BASE = "https://www.formula1telemetry.com/drivers";

function normalizeSlug(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function findDriver(idParam: string, list: ProDriver[] = PRO_DRIVERS): ProDriver | undefined {
  const norm = normalizeSlug(decodeURIComponent(idParam));
  return list.find((d) => {
    const cleanName = normalizeSlug(d.name);
    return (
      d.id.toLowerCase() === norm ||
      d.code.toLowerCase() === norm ||
      cleanName.replace(/[^a-z0-9]+/g, "_") === norm ||
      cleanName.replace(/[^a-z0-9]+/g, "-") === norm ||
      cleanName.split(" ").pop() === norm
    );
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const driver = findDriver(id);

  if (!driver) {
    return {
      title: "Driver Profile",
      description: "Formula 1 driver telemetry traces, speed deltas, and championship stats.",
    };
  }

  const title = `${driver.name} ${SEASON_YEAR} F1 Telemetry & Stats`;
  const description = `Analyze ${driver.name}'s ${SEASON_YEAR} telemetry profile for ${driver.constructorName}. Pace offset of ${driver.speedOffset} km/h, #${driver.number}, and ${driver.seasonPoints} championship points.`;

  return {
    title,
    description: description.slice(0, 160),
    alternates: {
      canonical: `${CANONICAL_BASE}/${driver.id}`,
    },
    openGraph: {
      title: `${title} | Formula 1 Telemetry`,
      description,
      url: `${CANONICAL_BASE}/${driver.id}`,
      type: "profile",
    },
  };
}

export default async function DriverDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (RETIRED_OR_RESERVE_2026_SLUGS.has(normalizeSlug(decodeURIComponent(id)))) {
    permanentRedirect("/drivers");
  }

  const { drivers: liveDrivers } = await getLiveStandingsSnapshot();
  const pointsStarted = hasSeasonPointsStarted(liveDrivers);
  const matchedLive = findDriver(id, liveDrivers);
  const matchedStatic = findDriver(id, PRO_DRIVERS) || (matchedLive ? matchDriverProfile(matchedLive.code, matchedLive.name, matchedLive.id) : undefined);
  const driver = matchedLive || matchedStatic;

  if (!driver) {
    notFound();
  }

  const teamColor = driver.teamColor || getTeamColor(driver.constructorId);
  const canonicalUrl = `${CANONICAL_BASE}/${driver.id}`;

  const personSchema = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${canonicalUrl}/#driver`,
    name: driver.name,
    url: canonicalUrl,
    image: `${canonicalUrl}/opengraph-image`,
    jobTitle: "Formula 1 Racing Driver",
    nationality: driver.country,
    affiliation: {
      "@type": "SportsTeam",
      name: driver.constructorName,
    },
    knowsAbout: [
      "Formula 1 Telemetry",
      "Motorsport Racecraft",
      "Vehicle Dynamics",
    ],
    identifier: `#${driver.number}`,
  };

  const driverFaqs = [
    {
      question: `What car number and team does ${driver.name} drive for in ${SEASON_YEAR}?`,
      answer: `${driver.name} drives car #${driver.number} (${driver.code}) for ${driver.constructorName} in the ${SEASON_YEAR} FIA Formula 1 World Championship.`,
    },
    {
      question: `How many points does ${driver.name} have in the ${SEASON_YEAR} F1 standings?`,
      answer: pointsStarted
        ? `${driver.name} sits at P${driver.championshipRank} in the ${SEASON_YEAR} World Championship with ${driver.seasonPoints} points and ${driver.wins} race wins.`
        : `${driver.name} enters the ${SEASON_YEAR} season at 0 points (seeded P${driver.championshipRank}) with ${driver.constructorName} ahead of Round 1 in Bahrain.`,
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: driverFaqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://www.formula1telemetry.com",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Drivers",
        item: "https://www.formula1telemetry.com/drivers",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: driver.name,
        item: canonicalUrl,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 w-full max-w-full overflow-hidden">
        {/* Navigation & Breadcrumbs */}
        <div className="flex items-center justify-between">
          <Link
            href="/drivers"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Driver Grid</span>
          </Link>
          <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 hidden sm:flex items-center gap-2">
            <Link href="/" className="hover:text-zinc-300">Home</Link>
            <span>/</span>
            <Link href="/drivers" className="hover:text-zinc-300">Drivers</Link>
            <span>/</span>
            <span className="text-zinc-200">{driver.name}</span>
          </nav>
        </div>

        {/* Hero Header */}
        <header className="p-6 sm:p-8 rounded-2xl bg-carbon-900 border border-zinc-800 shadow-2xl relative overflow-hidden space-y-4">
          <div
            className="absolute top-0 left-0 w-2 h-full"
            style={{ backgroundColor: teamColor }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span
                className="font-mono text-3xl sm:text-4xl font-black tracking-tight"
                style={{ color: teamColor }}
              >
                #{driver.number}
              </span>
              <Badge variant="outline" className="text-xs font-mono uppercase">
                {driver.code}
              </Badge>
              <Badge variant="secondary" className="text-xs font-mono">
                {driver.country}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="text-amber-400 font-bold flex items-center gap-1 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/30">
                <Award className="w-3.5 h-3.5" />
                <span>Rank P{driver.championshipRank} ({driver.seasonPoints} pts)</span>
              </span>
            </div>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white uppercase tracking-tight">
            {driver.name}
          </h1>
          <p className="text-base text-zinc-300 font-medium">
            {driver.constructorName} • {SEASON_YEAR} Championship Driver Profile &amp; Telemetry Trace
          </p>

          <QuickAnswer
            question={`How does ${driver.name}'s telemetry compare?`}
            answer={`Driving for ${driver.constructorName} with car #${driver.number}, ${driver.name} exhibits a telemetry pace offset of ${driver.speedOffset > 0 ? `+${driver.speedOffset}` : driver.speedOffset} km/h and a throttle aggression factor of ${driver.throttleAggression}. ${pointsStarted ? `Holding P${driver.championshipRank} with ${driver.seasonPoints} points` : `Seeded P${driver.championshipRank} for ${SEASON_YEAR}`}, their telemetry is defined by precise corner-entry trail-braking and early throttle exit traction.`}
          />
        </header>

        {/* Telemetry Metric KPI Cards */}
        <section aria-label="Driver Performance KPI Metrics" className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-zinc-800 bg-carbon-900/90">
            <CardContent className="p-4 space-y-1 font-mono">
              <span className="text-[10px] text-zinc-500 uppercase block">Championship Rank</span>
              <span className="text-2xl font-black text-amber-400">P{driver.championshipRank}</span>
              <span className="text-xs text-zinc-400 block">{driver.seasonPoints} Season Points</span>
            </CardContent>
          </Card>

          <Card className="border-zinc-800 bg-carbon-900/90">
            <CardContent className="p-4 space-y-1 font-mono">
              <span className="text-[10px] text-zinc-500 uppercase block">Pace Delta Offset</span>
              <span className="text-2xl font-black text-racing-cyan">
                {driver.speedOffset > 0 ? `+${driver.speedOffset}` : driver.speedOffset} km/h
              </span>
              <span className="text-xs text-zinc-400 block">Relative to median grid</span>
            </CardContent>
          </Card>

          <Card className="border-zinc-800 bg-carbon-900/90">
            <CardContent className="p-4 space-y-1 font-mono">
              <span className="text-[10px] text-zinc-500 uppercase block">Throttle Aggression</span>
              <span className="text-2xl font-black text-racing-red">{driver.throttleAggression}x</span>
              <span className="text-xs text-zinc-400 block">Corner exit rate</span>
            </CardContent>
          </Card>

          <Card className="border-zinc-800 bg-carbon-900/90">
            <CardContent className="p-4 space-y-1 font-mono">
              <span className="text-[10px] text-zinc-500 uppercase block">Constructor</span>
              <span className="text-lg font-bold text-white truncate block">{driver.constructorName}</span>
              <span className="text-xs text-zinc-400 block">Car #{driver.number}</span>
            </CardContent>
          </Card>
        </section>

        {/* Immediate Pro Conversion Hook */}
        <ProMarketingCard
          compact
          title={`Compare ${driver.name}'s ${SEASON_YEAR} Telemetry Traces Live`}
          subtitle={`Overlay #${driver.number}'s throttle, braking (-4.9G), gear shifts & 350kW Overtake deploy against any rival for $9.99/mo.`}
          contextTag={`${SEASON_YEAR} DRIVER TELEMETRY`}
        />

        {/* 200+ WORDS DATA-DERIVED PROSE ARTICLE */}
        <article className="p-6 sm:p-8 rounded-2xl bg-carbon-900/60 border border-zinc-800 space-y-6 text-zinc-300 leading-relaxed text-sm">
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-racing-red" />
            <span>Driver Telemetry Analysis &amp; Driving Style</span>
          </h2>

          <div className="space-y-4 text-xs sm:text-sm text-zinc-300">
            <p>
              In the {SEASON_YEAR} Formula 1 World Championship, <strong>{driver.name}</strong> pilots the <strong>{driver.constructorName}</strong> machine bearing the iconic race number <strong>#{driver.number}</strong>. Telemetry log traces demonstrate a distinct driver signature characterized by a calibrated <strong>pace offset of {driver.speedOffset > 0 ? `+${driver.speedOffset}` : driver.speedOffset} km/h</strong> across high-speed and technical sectors relative to the grid median. With a throttle aggression rating of <strong>{driver.throttleAggression}x</strong>, {driver.name} maximizes power-down transitions out of medium-speed corners without inducing snap oversteer.
            </p>
            <p>
              Analyzing high-frequency brake and throttle telemetry data reveals exceptional deceleration control into heavy braking zones exceeding 4.8G. {driver.name} utilizes progressive trail-braking to maintain front-axle aerodynamic load and steering authority right up to the apex curb. This driving dynamic minimizes understeer tendencies and enables earlier vehicle rotation, setting up flat-out acceleration runs down subsequent straights and through active-aero corridors.
            </p>
            <p>
              On tyre degradation management, {driver.name} consistently maintains stable stint degradation slopes, preserving the delicate tread surface on both Medium and Hard compounds during long green-flag sequences. Currently {pointsStarted ? <>positioned at <strong>P{driver.championshipRank} in the World Championship with {driver.seasonPoints} points</strong></> : <>seeded <strong>P{driver.championshipRank} entering Round 1 in Bahrain</strong></>}, their telemetry consistency remains a vital asset in {driver.constructorName}&apos;s championship campaign across all {SEASON_TOTAL_ROUNDS} Grand Prix circuits.
            </p>
          </div>

          <div className="pt-4 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Championship Standing: <strong>P{driver.championshipRank} ({driver.seasonPoints} points)</strong></span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/teams/${driver.constructorId}`}>
                <Button variant="outline" size="sm" className="text-xs font-mono">
                  {driver.constructorName} Team Profile
                </Button>
              </Link>
              <Link href="/standings">
                <Button variant="outline" size="sm" className="text-xs font-mono gap-1.5">
                  <span>View Full Standings Table</span>
                  <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
                </Button>
              </Link>
            </div>
          </div>
        </article>

        {/* Telemetry Comparison Table Alternative */}
        <section aria-label="Driver Telemetry Specifications" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>Driver Engineering &amp; Telemetry Specification Table</span>
            </h2>
            <span className="text-xs font-mono text-zinc-500">{SEASON_YEAR} SEASON TELEMETRY</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-carbon-900 shadow-xl">
            <table className="w-full text-left font-mono text-xs">
              <caption className="sr-only">Detailed telemetry statistics and specs for {driver.name}</caption>
              <thead className="bg-zinc-950 text-zinc-400 uppercase text-[11px] border-b border-zinc-800">
                <tr>
                  <th scope="col" className="py-2.5 px-4">Telemetry Channel</th>
                  <th scope="col" className="py-2.5 px-4">Driver Metric</th>
                  <th scope="col" className="py-2.5 px-4">Championship Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Driver Name &amp; Code</td>
                  <td className="py-2.5 px-4">{driver.name} ({driver.code})</td>
                  <td className="py-2.5 px-4 text-zinc-400">Competitor Racing Number #{driver.number}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Constructor Team</td>
                  <td className="py-2.5 px-4 text-white font-bold">{driver.constructorName}</td>
                  <td className="py-2.5 px-4 text-zinc-400">Championship Constructor Partner</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Championship Standing</td>
                  <td className="py-2.5 px-4 text-amber-400 font-bold">P{driver.championshipRank} ({driver.seasonPoints} points)</td>
                  <td className="py-2.5 px-4 text-zinc-400">Official FIA {SEASON_YEAR} Classification</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Relative Speed Offset</td>
                  <td className="py-2.5 px-4 text-racing-cyan font-bold">{driver.speedOffset > 0 ? `+${driver.speedOffset}` : driver.speedOffset} km/h</td>
                  <td className="py-2.5 px-4 text-zinc-400">Median corner-entry and apex delta velocity</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Throttle Aggression Index</td>
                  <td className="py-2.5 px-4 text-racing-red font-bold">{driver.throttleAggression}x</td>
                  <td className="py-2.5 px-4 text-zinc-400">Exit power delivery curve on traction zones</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Home Country</td>
                  <td className="py-2.5 px-4">{driver.country}</td>
                  <td className="py-2.5 px-4 text-zinc-400">FIA Super License Registration</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Pro Telemetry CTA Banner */}
        <ProMarketingCard
          title={`Overlay ${driver.name}'s Telemetry Against Any Rival`}
          subtitle={`Analyze speed curves, throttle percentages, and brake traces side-by-side with ${driver.name} on any circuit. Instant access for $9.99/mo.`}
          contextTag="DRIVER TELEMETRY ANALYSIS"
        />
      </div>
    </>
  );
}
