import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { GitCompare, ChevronRight, Activity } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { COMPARE_PAIRS, resolveDriverByToken } from "@/lib/compare-pairs";
import { getLiveStandingsSnapshot } from "@/lib/api/f1-live-server";
import { SEASON_YEAR } from "@/lib/season";

export const revalidate = 900; // ISR 15 mins

const CANONICAL_URL = "https://www.formula1telemetry.com/compare";

export const metadata: Metadata = {
  title: `Compare ${SEASON_YEAR} F1 Drivers Telemetry Head-to-Head`,
  description: `Side-by-side ${SEASON_YEAR} Formula 1 driver telemetry comparisons: Antonelli vs Verstappen, Hamilton vs Leclerc, Norris vs Piastri, Bearman vs Câmara, pace deltas, and throttle indexes.`,
  alternates: { canonical: CANONICAL_URL },
  openGraph: {
    title: `Compare F1 Drivers Telemetry & ${SEASON_YEAR} Stats Head-to-Head`,
    description: `Head-to-head ${SEASON_YEAR} championship pace offsets, points gaps, and teammate telemetry comparisons across the entire Formula 1 grid.`,
    url: CANONICAL_URL,
    type: "website",
  },
};

export default async function CompareIndexPage() {
  const { drivers } = await getLiveStandingsSnapshot();

  const resolvedPairs = COMPARE_PAIRS.map((pair) => ({
    ...pair,
    d1: resolveDriverByToken(pair.driver1Id, drivers),
    d2: resolveDriverByToken(pair.driver2Id, drivers),
  })).filter((p) => p.d1 && p.d2);

  const faqs = [
    {
      question: "How does driver telemetry comparison work in F1?",
      answer:
        "Driver telemetry comparisons overlay speed curves, throttle aggression, braking pressure, and sector deltas between two cars to isolate where lap time is gained through corner entry, apex rotation, or straight-line efficiency.",
    },
    {
      question: "Why compare F1 teammates directly?",
      answer:
        "Comparing teammates (such as Antonelli vs Russell or Bearman vs Câmara) removes major chassis and power unit differences, exposing pure driver braking modulation and corner-exit traction.",
    },
  ];

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.formula1telemetry.com" },
      { "@type": "ListItem", position: 2, name: "Driver Comparisons", item: CANONICAL_URL },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }} />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 sm:space-y-10 overflow-x-hidden">
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 flex items-center gap-2">
          <Link href="/" className="hover:text-zinc-300">Home</Link>
          <span>/</span>
          <span className="text-zinc-200">Compare Drivers</span>
        </nav>

        <header className="space-y-3">
          <div className="flex items-center gap-2">
            <Badge variant="racing" className="text-xs">HEAD-TO-HEAD ANALYTICS</Badge>
            <span className="text-xs font-mono text-zinc-500">{SEASON_YEAR} TELEMETRY MATCHUPS</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <GitCompare className="w-7 h-7 sm:w-10 sm:h-10 text-racing-red shrink-0 mt-0.5 sm:mt-0" />
            <span className="min-w-0 break-words">F1 Driver Telemetry Matchups</span>
          </h1>
          <QuickAnswer
            question={`Which F1 driver matchups have the tightest telemetry deltas in ${SEASON_YEAR}?`}
            answer={`The headline ${SEASON_YEAR} telemetry battles pit reigning World Champion Andrea Kimi Antonelli against Max Verstappen and Charles Leclerc, alongside fierce intra-team duels including Hamilton vs Leclerc at Ferrari, Norris vs Piastri at McLaren, Verstappen vs Hadjar at Red Bull, and Bearman vs rookie Rafael Câmara at Haas.`}
          />
        </header>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {resolvedPairs.map((item) => {
            const d1 = item.d1!;
            const d2 = item.d2!;
            return (
              <Link key={item.slug} href={`/compare/${item.slug}`} prefetch={false}>
                <Card className="hover:border-zinc-700 transition-all hover:-translate-y-1 bg-carbon-900/90 group h-full">
                  <CardContent className="p-5 flex flex-col justify-between h-full space-y-4">
                    <div className="flex items-center justify-between">
                      <Badge
                        variant={item.category === "Title Rivalry" ? "racing" : "secondary"}
                        className="text-[10px] font-mono"
                      >
                        {item.category.toUpperCase()}
                      </Badge>
                      <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-white" />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-base font-black text-white">
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-4 rounded-full" style={{ backgroundColor: d1.teamColor }} />
                          <span>{d1.code} #{d1.number}</span>
                        </span>
                        <span className="text-xs font-mono text-zinc-500">VS</span>
                        <span className="flex items-center gap-1.5">
                          <span>{d2.code} #{d2.number}</span>
                          <span className="w-1.5 h-4 rounded-full" style={{ backgroundColor: d2.teamColor }} />
                        </span>
                      </div>
                      <h2 className="text-sm font-bold text-zinc-200 group-hover:text-racing-red transition-colors">
                        {d1.name} vs {d2.name}
                      </h2>
                      <p className="text-xs text-zinc-400">{item.headline}</p>
                    </div>

                    <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-400">
                      <span>{d1.seasonPoints} vs {d2.seasonPoints} pts</span>
                      <span className="text-racing-cyan flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5" />
                        Compare Delta
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </section>

        <ProMarketingCard
          title="Unlock Full OpenF1 Lap-by-Lap Trace Overlays"
          subtitle={`Compare speed, throttle, brake, gear, and corner delta between any two drivers from any ${SEASON_YEAR} Grand Prix session.`}
          contextTag="DUAL-DRIVER TELEMETRY"
        />

        <FAQAccordion items={faqs} title="F1 Head-to-Head Comparison FAQ" />
      </div>
    </>
  );
}
