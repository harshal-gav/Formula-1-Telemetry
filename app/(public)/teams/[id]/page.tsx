import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Cpu, Users, ArrowRight } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { TEAM_PROFILES, findTeamProfile, normalizeTeamSlug } from "@/lib/teams";
import { getLiveStandingsSnapshot } from "@/lib/api/f1-live-server";
import {
  SEASON_CONSTRUCTOR_COUNT,
  SEASON_TOTAL_ROUNDS,
  SEASON_YEAR,
  hasSeasonPointsStarted,
} from "@/lib/season";

export const revalidate = 900; // ISR 15 mins

export function generateStaticParams() {
  return TEAM_PROFILES.map((t) => ({ id: t.id }));
}

const CANONICAL_BASE = "https://www.formula1telemetry.com/teams";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const team = findTeamProfile(id);

  if (!team) {
    return {
      title: "F1 Constructor Telemetry Profile",
      description: `${SEASON_YEAR} Formula 1 constructor specs, chassis benchmarks, and driver lineup.`,
    };
  }

  const title = `${team.name} ${SEASON_YEAR} F1 Telemetry, Drivers & Specs`;
  const description = `Analyze ${team.fullName} in ${SEASON_YEAR}: ${team.chassis} chassis, ${team.powerUnit} power unit, championship points, and driver telemetry benchmarks.`;

  return {
    title,
    description: description.slice(0, 160),
    alternates: { canonical: `${CANONICAL_BASE}/${team.id}` },
    openGraph: { title: `${title} | Formula 1 Telemetry`, description, url: `${CANONICAL_BASE}/${team.id}`, type: "website" },
  };
}

export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const team = findTeamProfile(id);
  if (!team) notFound();

  const { drivers, constructors } = await getLiveStandingsSnapshot();
  const pointsStarted = hasSeasonPointsStarted(drivers);
  const liveConstructor = constructors.find((c) => normalizeTeamSlug(c.id) === team.id);
  const rank = liveConstructor ? parseInt(liveConstructor.position, 10) : team.fallbackRank;
  const points = liveConstructor ? liveConstructor.points : team.fallbackPoints.toString();
  const wins = liveConstructor ? liveConstructor.wins : team.fallbackWins.toString();

  const teamDrivers = drivers.filter((d) => normalizeTeamSlug(d.constructorId) === team.id);
  const canonicalUrl = `${CANONICAL_BASE}/${team.id}`;

  const faqs = [
    {
      question: `Who drives for ${team.name} in ${SEASON_YEAR}?`,
      answer: `${team.fullName} competes with ${teamDrivers.map((d) => `${d.name} (#${d.number})`).join(", ") || `its official ${SEASON_YEAR} championship lineup`} in the ${team.chassis}.`,
    },
    {
      question: `What engine powers the ${team.name} ${SEASON_YEAR} F1 car?`,
      answer: `The ${team.chassis} is powered by the ${team.powerUnit} under the ${SEASON_YEAR} active aerodynamics and 58/42 ICE-ERS hybrid regulations.`,
    },
    {
      question: `Where does ${team.name} rank in the ${SEASON_YEAR} Constructors' Championship?`,
      answer: pointsStarted
        ? `${team.name} holds P${rank} in the ${SEASON_YEAR} World Constructors' Championship with ${points} points and ${wins} race victories.`
        : `${team.name} enters ${SEASON_YEAR} seeded P${rank} at 0 points ahead of Round 1 in Bahrain.`,
    },
  ];

  const teamSchema = {
    "@context": "https://schema.org",
    "@type": "SportsTeam",
    "@id": `${canonicalUrl}/#team`,
    name: team.fullName,
    sport: "Formula 1",
    location: { "@type": "Place", name: team.base },
    athlete: teamDrivers.map((d) => ({
      "@type": "Person",
      name: d.name,
      url: `https://www.formula1telemetry.com/drivers/${d.id}`,
    })),
  };

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.formula1telemetry.com" },
      { "@type": "ListItem", position: 2, name: "Teams", item: CANONICAL_BASE },
      { "@type": "ListItem", position: 3, name: team.name, item: canonicalUrl },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(teamSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 sm:space-y-10 overflow-x-hidden">
        <div className="flex items-center justify-between">
          <Link href="/teams" className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All {SEASON_CONSTRUCTOR_COUNT} Constructors</span>
          </Link>
          <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 hidden sm:flex items-center gap-2">
            <Link href="/" className="hover:text-zinc-300">Home</Link>
            <span>/</span>
            <Link href="/teams" className="hover:text-zinc-300">Teams</Link>
            <span>/</span>
            <span className="text-zinc-200">{team.name}</span>
          </nav>
        </div>

        <header className="p-5 sm:p-8 rounded-2xl bg-carbon-900 border border-zinc-800 shadow-2xl relative overflow-hidden space-y-4">
          <div className="absolute top-0 left-0 w-2 h-full" style={{ backgroundColor: team.color }} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="racing" className="text-xs font-mono">{team.chassis}</Badge>
              <Badge variant="outline" className="text-xs font-mono text-amber-400 border-amber-500/40">
                P{rank} • {points} PTS
              </Badge>
            </div>
            <span className="text-xs font-mono text-zinc-400">{team.base}</span>
          </div>

          <h1 className="text-2xl sm:text-5xl font-black text-white uppercase tracking-tight break-words">
            {team.fullName}
          </h1>

          <QuickAnswer
            question={`How is ${team.name} performing in the ${SEASON_YEAR} F1 championship?`}
            answer={
              pointsStarted
                ? `${team.fullName} ranks P${rank} in the ${SEASON_YEAR} Constructors' Championship with ${points} points and ${wins} wins. Racing the ${team.chassis} powered by ${team.powerUnit}, the team focuses on ${team.aeroFocus.toLowerCase()}.`
                : `${team.fullName} enters the ${SEASON_YEAR} championship seeded P${rank} with the ${team.chassis} powered by ${team.powerUnit}, focusing on ${team.aeroFocus.toLowerCase()} across ${SEASON_TOTAL_ROUNDS} rounds.`
            }
          />
        </header>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono">
          <Card className="border-zinc-800 bg-carbon-900/90">
            <CardContent className="p-4 space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Championship Rank</span>
              <span className="text-2xl font-black text-amber-400">P{rank}</span>
              <span className="text-xs text-zinc-400 block">{points} pts ({wins} wins)</span>
            </CardContent>
          </Card>
          <Card className="border-zinc-800 bg-carbon-900/90">
            <CardContent className="p-4 space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">{SEASON_YEAR} Chassis</span>
              <span className="text-2xl font-black text-white">{team.chassis}</span>
              <span className="text-xs text-zinc-400 block">TP: {team.teamPrincipal}</span>
            </CardContent>
          </Card>
          <Card className="border-zinc-800 bg-carbon-900/90 col-span-2">
            <CardContent className="p-4 space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Hybrid Power Unit</span>
              <span className="text-lg font-bold text-racing-cyan block truncate">{team.powerUnit}</span>
              <span className="text-xs text-zinc-400 block truncate">{team.aeroFocus}</span>
            </CardContent>
          </Card>
        </section>

        <section aria-label={`${SEASON_YEAR} Driver Lineup`} className="space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-racing-red" />
            <span>{team.name} {SEASON_YEAR} Driver Lineup &amp; Telemetry</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {teamDrivers.map((d) => (
              <Link key={d.id} href={`/drivers/${d.id}`}>
                <Card className="border-zinc-800 bg-carbon-900/90 hover:border-zinc-700 transition-colors">
                  <CardContent className="p-5 flex items-center justify-between font-mono">
                    <div>
                      <span className="text-xs font-bold" style={{ color: team.color }}>
                        #{d.number} • {d.code}
                      </span>
                      <h3 className="text-lg font-extrabold text-white">{d.name}</h3>
                      <span className="text-xs text-zinc-400">
                        Rank P{d.championshipRank} • {d.seasonPoints} pts ({d.wins} wins)
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-zinc-500 block">PACE OFFSET</span>
                      <span className="text-sm font-bold text-racing-cyan">
                        {d.speedOffset > 0 ? `+${d.speedOffset}` : d.speedOffset} km/h
                      </span>
                      <span className="text-[10px] text-zinc-500 block mt-1">
                        Throttle {d.throttleAggression}x
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
          {teamDrivers.length >= 2 && (
            <div className="pt-1">
              <Link
                href={`/compare/${teamDrivers[0].code.toLowerCase()}-vs-${teamDrivers[1].code.toLowerCase()}`}
                className="block sm:inline-block w-full sm:w-auto max-w-full"
              >
                <Button variant="outline" size="sm" className="w-full sm:w-auto text-xs font-mono gap-1.5 text-racing-cyan border-cyan-500/40">
                  <span className="min-w-0">Compare {teamDrivers[0].name} vs {teamDrivers[1].name} Telemetry</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Button>
              </Link>
            </div>
          )}
        </section>

        <article className="p-6 sm:p-8 rounded-2xl bg-carbon-900/60 border border-zinc-800 space-y-4 text-sm text-zinc-300 leading-relaxed">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-amber-400" />
            <span>{SEASON_YEAR} Aerodynamic &amp; Power Unit Engineering Summary</span>
          </h2>
          <p>{team.summary}</p>
          <p>
            Operating from {team.base} under Team Principal {team.teamPrincipal}, the {team.chassis} balances {team.aeroFocus.toLowerCase()} with active front and rear aerodynamics and 375kW braking energy harvesting from the {team.powerUnit}.
          </p>
        </article>

        <ProMarketingCard
          title={`Inspect Live Telemetry for ${team.name}`}
          subtitle={`Compare braking traces, speed traps, and stint degradation for ${team.name} across all ${SEASON_TOTAL_ROUNDS} rounds.`}
          contextTag="CONSTRUCTOR TELEMETRY SUITE"
        />

        <FAQAccordion items={faqs} title={`${team.name} ${SEASON_YEAR} F1 FAQ`} />
      </div>
    </>
  );
}
