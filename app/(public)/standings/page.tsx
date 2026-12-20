import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Trophy, Calendar } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { LiveStandingsTables } from "@/components/racing/live-standings-client";
import { getLiveStandingsSnapshot } from "@/lib/api/f1-live-server";
import {
  SEASON_CONSTRUCTOR_COUNT,
  SEASON_DRIVER_COUNT,
  SEASON_YEAR,
  hasSeasonPointsStarted,
} from "@/lib/season";

export const revalidate = 300; // ISR 5 mins + live client sync

const CANONICAL_URL = "https://www.formula1telemetry.com/standings";

export const metadata: Metadata = {
  title: `${SEASON_YEAR} F1 Championship Standings`,
  description: `Official ${SEASON_YEAR} Formula 1 World Championship points standings for drivers and constructors, title battle differentials, and race victory totals.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: `${SEASON_YEAR} F1 Championship Standings | Formula 1 Telemetry`,
    description: `Championship points tables, constructor standings, race wins, and podium totals for the ${SEASON_YEAR} Formula 1 season.`,
    url: CANONICAL_URL,
    type: "website",
  },
};

export default async function StandingsPage() {
  const { drivers: driversList, constructors: constructorsList } =
    await getLiveStandingsSnapshot();

  const p1 = driversList[0];
  const p2 = driversList[1];
  const p3 = driversList[2];
  const c1 = constructorsList[0];
  const c2 = constructorsList[1];
  const c3 = constructorsList[2];
  const pointsStarted = hasSeasonPointsStarted(driversList);

  const dynamicFaqs = [
    {
      question: `Who leads the ${SEASON_YEAR} Formula 1 World Championship?`,
      answer: pointsStarted
        ? `${p1.name} leads the ${SEASON_YEAR} Drivers' Championship with ${p1.seasonPoints} points and ${p1.wins} victories driving for ${p1.constructorName}, followed by ${p2.constructorName}'s ${p2.name} (${p2.seasonPoints} points) and ${p3.constructorName}'s ${p3.name} (${p3.seasonPoints} points).`
        : `Ahead of the ${SEASON_YEAR} season opener in Bahrain (March 14), all ${SEASON_DRIVER_COUNT} drivers start at 0 points, led by defending 2026 World Champion ${p1.name} (${p1.constructorName}), ${p2.name} (${p2.constructorName}), and ${p3.name} (${p3.constructorName}). Standings sync live after Round 1.`,
    },
    {
      question: "How are points awarded in Formula 1?",
      answer:
        "Championship points are awarded to the top 10 finishers in a Grand Prix: 25-18-15-12-10-8-6-4-2-1. Sprint races (10 weekends in 2027) award 8-7-6-5-4-3-2-1 to the top 8 finishers.",
    },
    {
      question: `Which team leads the ${SEASON_YEAR} Constructors' Championship?`,
      answer: pointsStarted
        ? `${c1.name} holds P1 in the World Constructors' Championship with ${c1.points} points and ${c1.wins} victories, followed by ${c2.name} (${c2.points} points) and ${c3.name} (${c3.points} points).`
        : `Entering Round 1 of the ${SEASON_YEAR} season, all ${SEASON_CONSTRUCTOR_COUNT} constructors start on 0 points, seeded behind defending World Champions ${c1.name}, ${c2.name}, and ${c3.name}.`,
    },
    {
      question: "How often is this standings table updated?",
      answer:
        "The championship standings synchronize automatically in real time from official timing classifications after each Grand Prix and Sprint.",
    },
  ];

  const lastUpdated = new Date().toISOString();

  const datasetSchema = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${CANONICAL_URL}/#dataset`,
    name: `${SEASON_YEAR} Formula 1 Championship Standings Dataset`,
    description: `Official point totals, race victories, positions, and constructor affiliations for the ${SEASON_YEAR} FIA Formula 1 World Championship.`,
    url: CANONICAL_URL,
    dateModified: lastUpdated,
    license: "https://www.formula1telemetry.com/terms",
    isAccessibleForFree: true,
    creator: {
      "@type": "Organization",
      name: "Formula 1 Telemetry",
    },
    variableMeasured: ["Points", "Championship Position", "Race Wins", "Constructor Affiliation"],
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
        name: "Standings",
        item: CANONICAL_URL,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: dynamicFaqs.map((faq) => ({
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 w-full max-w-full overflow-hidden">
        {/* Breadcrumb nav */}
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 flex items-center gap-2">
          <Link href="/" className="hover:text-zinc-300 transition-colors">Home</Link>
          <span>/</span>
          <span className="text-zinc-200">Standings</span>
        </nav>

        {/* Page Header */}
        <header className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="racing" className="text-xs">WORLD CHAMPIONSHIP</Badge>
              <span className="text-xs font-mono text-zinc-500 uppercase">OFFICIAL CLASSIFICATION</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
              <Calendar className="w-3.5 h-3.5 text-zinc-500" />
              <span>
                {SEASON_YEAR} Season •{" "}
                {pointsStarted ? "Live Post-Round Classification" : "Pre-Season Classification"}
              </span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight uppercase flex items-center gap-2.5 sm:gap-3">
            <Trophy className="w-7 h-7 sm:w-8 h-8 text-amber-400 shrink-0" />
            <span>{SEASON_YEAR} Formula 1 Championship Standings</span>
          </h1>

          <QuickAnswer
            question={`What are the ${SEASON_YEAR} Formula 1 standings?`}
            answer={
              pointsStarted
                ? `In the ${SEASON_YEAR} Formula 1 World Championship, ${p1.name} leads the Drivers' Championship with ${p1.seasonPoints} points and ${p1.wins} victories for ${p1.constructorName}, followed by ${p2.constructorName}'s ${p2.name} (${p2.seasonPoints} pts) and ${p3.constructorName}'s ${p3.name} (${p3.seasonPoints} pts). ${c1.name} leads the World Constructors' Championship with ${c1.points} points ahead of ${c2.name} (${c2.points} pts).`
                : `For the ${SEASON_YEAR} Formula 1 World Championship (${SEASON_DRIVER_COUNT} drivers across ${SEASON_CONSTRUCTOR_COUNT} constructors), standings start at 0 points ahead of Round 1 in Bahrain (March 14), seeded by defending champions ${p1.name} and ${c1.name}. Tables update live after every Sprint and Grand Prix.`
            }
          />

          <p className="text-xs sm:text-sm text-zinc-400 max-w-xl">
            Point standings, title battle differentials, and race victory totals for both the Driver&apos;s World Championship and Constructor&apos;s World Championship.
          </p>
        </header>

        {/* Top Conversion Prompt */}
        <ProMarketingCard
          compact
          title={`Track the ${SEASON_YEAR} Title Battle Telemetry Live`}
          subtitle="Compare pace evolution, tyre cliffs & corner deltas across every championship contender for $9.99/mo."
          contextTag={`${SEASON_YEAR} CHAMPIONSHIP PRO PASS`}
        />

        {/* Live-synced Driver & Constructor Standings Tables */}
        <LiveStandingsTables
          initialDrivers={driversList}
          initialConstructors={constructorsList}
        />

        {/* Pro Marketing Card */}
        <ProMarketingCard
          title="Analyze Championship Pace Deltas with Pro"
          subtitle={`Compare team telemetry curves, aerodynamic efficiency ratings, and tyre degradation metrics across the entire ${SEASON_YEAR} grid.`}
          contextTag="CHAMPIONSHIP ANALYTICS"
        />

        {/* Compact, Crawlable FAQ Accordion */}
        <FAQAccordion
          items={dynamicFaqs}
          title="Championship Standings FAQ"
          subtitle="Technical answers regarding scoring systems, sprint points, and championship deciders."
          className="pt-6 border-t border-zinc-800/80"
        />
      </div>
    </>
  );
}
