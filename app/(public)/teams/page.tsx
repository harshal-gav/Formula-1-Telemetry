import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, ChevronRight, Users, Trophy } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { TEAM_PROFILES, normalizeTeamSlug } from "@/lib/teams";
import { getLiveStandingsSnapshot } from "@/lib/api/f1-live-server";

export const revalidate = 3600; // ISR hourly to reduce Vercel ISR reads/writes

const CANONICAL_URL = "https://www.formula1telemetry.com/teams";

export const metadata: Metadata = {
  title: "2026 F1 Teams & Constructors Telemetry Profiles | F1 Telemetry",
  description:
    "Explore all 11 2026 Formula 1 constructors including Mercedes, Ferrari, Red Bull Racing, McLaren, Audi, and Cadillac with chassis specs, power units, and live points.",
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: "2026 F1 Teams & Constructors Telemetry Profiles | F1 Telemetry",
    description:
      "Constructor profiles, 2026 power units, chassis codes, driver lineups, and telemetry benchmarks for all 11 Formula 1 teams.",
    url: CANONICAL_URL,
    type: "website",
  },
};

export default async function TeamsDirectoryPage() {
  const { drivers, constructors } = await getLiveStandingsSnapshot();

  const mergedTeams = TEAM_PROFILES.map((profile) => {
    const live = constructors.find(
      (c) => normalizeTeamSlug(c.id) === profile.id
    );
    const teamDrivers = drivers.filter(
      (d) => normalizeTeamSlug(d.constructorId) === profile.id
    );
    return {
      ...profile,
      rank: live ? parseInt(live.position, 10) : profile.fallbackRank,
      points: live ? live.points : profile.fallbackPoints.toString(),
      wins: live ? live.wins : profile.fallbackWins.toString(),
      teamDrivers,
    };
  }).sort((a, b) => a.rank - b.rank);

  const leader = mergedTeams[0];
  const faqs = [
    {
      question: "How many constructors compete in the 2026 Formula 1 season?",
      answer:
        "11 Formula 1 constructors compete in the 2026 World Championship, including returning grid titans Mercedes, Ferrari, Red Bull Racing, and McLaren alongside works newcomer Audi and the expansion Cadillac F1 Team.",
    },
    {
      question: "Which constructor leads the 2026 F1 championship?",
      answer: `${leader.name} (${leader.fullName}) leads the 2026 Constructors' Championship with ${leader.points} points and ${leader.wins} Grand Prix victories using the ${leader.chassis} chassis and ${leader.powerUnit} power unit.`,
    },
    {
      question: "Which engines and power units power F1 teams in 2026?",
      answer:
        "Five power unit manufacturers supply the 2026 grid: Mercedes-AMG HPP (Mercedes, McLaren, Alpine, Williams), Ferrari (Ferrari, Haas, Cadillac), Red Bull Ford Powertrains (Red Bull Racing, RB), Honda (Aston Martin), and Audi (Audi works team).",
    },
  ];

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.formula1telemetry.com" },
      { "@type": "ListItem", position: 2, name: "Teams", item: CANONICAL_URL },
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 flex items-center gap-2">
          <Link href="/" className="hover:text-zinc-300 transition-colors">Home</Link>
          <span>/</span>
          <span className="text-zinc-200">Teams</span>
        </nav>

        <header className="space-y-3">
          <div className="flex items-center gap-2">
            <Badge variant="racing" className="text-xs">2026 CONSTRUCTORS</Badge>
            <span className="text-xs font-mono text-zinc-500">11 WORLD CHAMPIONSHIP TEAMS</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase flex items-center gap-3">
            <Shield className="w-8 h-8 sm:w-10 h-10 text-racing-red" />
            <span>2026 Formula 1 Teams &amp; Constructors</span>
          </h1>

          <QuickAnswer
            question="Who are the 2026 Formula 1 teams and power unit suppliers?"
            answer={`Eleven constructors compete in the 2026 Formula 1 championship led by ${leader.name} (${leader.points} pts, ${leader.wins} wins). The 2026 grid introduces Red Bull Ford Powertrains, Honda's Aston Martin works project, and debut entries from Audi and Cadillac alongside Mercedes and Ferrari.`}
          />
        </header>

        <section aria-label="2026 Formula 1 Teams Grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mergedTeams.map((team) => (
            <article key={team.id}>
              <Link href={`/teams/${team.id}`} prefetch={false}>
                <Card className="hover:border-zinc-700 transition-all hover:-translate-y-1 bg-carbon-900/90 group relative overflow-hidden h-full">
                  <div className="absolute top-0 left-0 w-1.5 h-full" style={{ backgroundColor: team.color }} />
                  <CardContent className="p-5 pl-6 flex flex-col justify-between h-full space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px] font-mono text-amber-400 border-amber-500/40">
                          P{team.rank} CONSTRUCTORS
                        </Badge>
                        <span className="text-[11px] font-mono text-zinc-500">{team.chassis}</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors" />
                    </div>

                    <div>
                      <h2 className="font-extrabold text-xl text-white group-hover:text-racing-red transition-colors">
                        {team.name}
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">{team.fullName}</p>
                      <p className="text-[11px] font-mono text-zinc-500 mt-1">PU: {team.powerUnit}</p>
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-zinc-800/80 text-xs font-mono">
                      <div className="flex justify-between">
                        <span className="text-zinc-500 flex items-center gap-1"><Trophy className="w-3 h-3 text-amber-400" /> Points / Wins:</span>
                        <span className="text-white font-bold">{team.points} pts • {team.wins}W</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500 flex items-center gap-1"><Users className="w-3 h-3 text-racing-cyan" /> Drivers:</span>
                        <span className="text-zinc-300 truncate max-w-[175px]">
                          {team.teamDrivers.slice(0, 2).map((d) => d.code).join(" / ") || "TBA"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </article>
          ))}
        </section>

        <ProMarketingCard
          title="Compare Constructor Car Telemetry Head-to-Head"
          subtitle="Overlay teammate and rival speed traces, braking points, and tyre stint decay across all 11 constructors."
          contextTag="CONSTRUCTOR TELEMETRY"
        />

        <FAQAccordion
          items={faqs}
          title="2026 F1 Constructors & Power Units FAQ"
          subtitle="Technical breakdown of chassis designations, hybrid power units, and championship standings."
          className="pt-6 border-t border-zinc-800/80"
        />
      </div>
    </>
  );
}
