import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Users, ChevronRight, Award } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { getTeamColor } from "@/lib/utils";
import { getLiveStandingsSnapshot } from "@/lib/api/f1-live-server";
import {
  SEASON_CONSTRUCTOR_COUNT,
  SEASON_DRIVER_COUNT,
  SEASON_YEAR,
} from "@/lib/season";

export const revalidate = 900; // ISR every 15 mins

const CANONICAL_URL = "https://www.formula1telemetry.com/drivers";

export const metadata: Metadata = {
  title: `${SEASON_YEAR} F1 Drivers Grid & Profiles`,
  description: `Complete ${SEASON_YEAR} Formula 1 driver roster, championship standings, career numbers, team telemetry benchmarks, and driver comparisons for all ${SEASON_DRIVER_COUNT} active drivers.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: `${SEASON_YEAR} F1 Drivers Grid & Profiles | Formula 1 Telemetry`,
    description: `Profiles, career statistics, telemetry offsets, and championship standings for all ${SEASON_DRIVER_COUNT} active Formula 1 drivers.`,
    url: CANONICAL_URL,
    type: "website",
  },
};

const DRIVER_FAQS = [
  {
    question: `Who are the top drivers in the ${SEASON_YEAR} Formula 1 World Championship?`,
    answer: `The ${SEASON_YEAR} grid is led by defending World Champion Andrea Kimi Antonelli (#12, Mercedes), Max Verstappen (#3, Red Bull Racing), George Russell (#63, Mercedes), Lando Norris (#4, McLaren), Lewis Hamilton (#44, Ferrari), and Charles Leclerc (#16, Ferrari), across the ${SEASON_DRIVER_COUNT}-driver roster.`,
  },
  {
    question: "How is driver telemetry pace offset calculated?",
    answer:
      "Driver pace offset reflects relative corner-entry and apex speed differentials in km/h compared against median grid telemetry across identical track sectors, adjusted for car aerodynamic baseline downforce.",
  },
  {
    question: "Can I compare telemetry traces between teammates?",
    answer:
      "Yes. The telemetry comparison suite allows subscribers to overlay teammate traces (such as Norris vs Piastri or Bearman vs Câmara) using identical car setups to analyze braking points, throttle pickup, and steering inputs.",
  },
  {
    question: "How often are driver championship standings updated?",
    answer:
      "Driver championship points, podium counts, and rankings update automatically within minutes of the official FIA race classification for each Grand Prix and Sprint.",
  },
];

export default async function DriversPage() {
  const { drivers } = await getLiveStandingsSnapshot();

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
        item: CANONICAL_URL,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: DRIVER_FAQS.map((faq) => ({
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 sm:space-y-10 overflow-x-hidden">
        {/* Breadcrumb nav */}
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 flex items-center gap-2">
          <Link href="/" className="hover:text-zinc-300 transition-colors">Home</Link>
          <span>/</span>
          <span className="text-zinc-200">Drivers</span>
        </nav>

        {/* Page Header */}
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="racing" className="text-xs">DRIVER ROSTER</Badge>
            <span className="text-xs font-mono text-zinc-500">
              {SEASON_DRIVER_COUNT} CHAMPIONSHIP DRIVERS
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <Users className="w-7 h-7 sm:w-10 sm:h-10 text-racing-red shrink-0 mt-0.5 sm:mt-0" />
            <span className="min-w-0 break-words">{SEASON_YEAR} Formula 1 Championship Drivers</span>
          </h1>

          <QuickAnswer
            question={`Who are the ${SEASON_YEAR} Formula 1 drivers?`}
            answer={`The ${SEASON_YEAR} Formula 1 grid features ${SEASON_DRIVER_COUNT} active drivers representing ${SEASON_CONSTRUCTOR_COUNT} constructor teams, headlined by defending World Champion Andrea Kimi Antonelli (#12, Mercedes), Max Verstappen (#3, Red Bull Racing), Lando Norris (#4, McLaren), Lewis Hamilton (#44, Ferrari), and Haas rookie Rafael Câmara (#50).`}
          />

          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Driver profiles, car racing numbers, constructor affiliations, and championship performance metrics for the active World Championship grid.{" "}
            <Link href="/teams" className="text-racing-cyan hover:underline">Explore {SEASON_YEAR} Teams</Link>{" "}
            •{" "}
            <Link href="/compare" className="text-racing-cyan hover:underline">Compare Drivers Head-to-Head</Link>
          </p>
        </header>

        {/* Grid of 2027 Championship Drivers (Server-rendered HTML) */}
        <section aria-label="Championship Drivers" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {drivers.map((driver) => {
            const teamColor = driver.teamColor || getTeamColor(driver.constructorId);

            return (
              <article key={driver.id}>
                <Link href={`/drivers/${driver.id}`} prefetch={false}>
                  <Card className="hover:border-zinc-700 bg-carbon-900/90 hover:-translate-y-1 transition-all group overflow-hidden relative h-full">
                    <div
                      className="absolute top-0 left-0 w-1.5 h-full"
                      style={{ backgroundColor: teamColor }}
                    />
                    <CardContent className="p-5 pl-6 flex flex-col justify-between h-full space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono text-xl font-black tracking-tight"
                            style={{ color: teamColor }}
                          >
                            #{driver.number}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500 uppercase px-1.5 py-0.5 rounded bg-zinc-800/80">
                            {driver.code}
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-400 flex items-center gap-1">
                          <Award className="w-3.5 h-3.5" />
                          <span>P{driver.championshipRank}</span>
                        </span>
                      </div>

                      <div>
                        <h2 className="font-bold text-base text-white group-hover:text-racing-red transition-colors flex items-center justify-between">
                          <span>{driver.name}</span>
                          <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors" />
                        </h2>
                        <span className="text-xs text-zinc-400 block mt-0.5 font-medium">
                          {driver.constructorName}
                        </span>
                        <span className="text-[11px] text-zinc-500 font-mono">
                          {driver.country}
                        </span>
                      </div>

                      <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono">
                        <div>
                          <span className="text-zinc-500 text-[10px] block">Points</span>
                          <span className="text-white font-bold">{driver.seasonPoints} pts</span>
                        </div>
                        <div className="text-right">
                          <span className="text-zinc-500 text-[10px] block">Pace Delta</span>
                          <span className="text-racing-cyan font-bold">
                            {driver.speedOffset > 0 ? `+${driver.speedOffset} km/h` : `${driver.speedOffset} km/h`}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </article>
            );
          })}
        </section>

        {/* Pro Marketing Section */}
        <ProMarketingCard
          title="Compare Head-to-Head Driver Telemetry Traces"
          subtitle="Compare any two drivers lap-by-lap across braking points, apex minimum speeds, and throttle response curves for $9.99/mo."
          contextTag="DRIVER TELEMETRY COMPARISON"
        />

        {/* Compact, Crawlable FAQ Accordion */}
        <FAQAccordion
          items={DRIVER_FAQS}
          title="Driver Profiles & Telemetry FAQ"
          subtitle="Technical answers regarding telemetry pace metrics, driver numbers, and teammate comparisons."
          className="pt-6 border-t border-zinc-800/80"
        />
      </div>
    </>
  );
}
