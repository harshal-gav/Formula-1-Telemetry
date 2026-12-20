import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, GitCompare, Activity, ArrowRight } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { COMPARE_PAIRS, parseComparePair } from "@/lib/compare-pairs";
import { getLiveStandingsSnapshot } from "@/lib/api/f1-live-server";
import { SEASON_YEAR, hasSeasonPointsStarted } from "@/lib/season";

export const revalidate = 900; // ISR 15 mins

export function generateStaticParams() {
  return COMPARE_PAIRS.map((p) => ({ pair: p.slug }));
}

const CANONICAL_BASE = "https://www.formula1telemetry.com/compare";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pair: string }>;
}): Promise<Metadata> {
  const { pair } = await params;
  const { driver1, driver2 } = parseComparePair(pair);

  if (!driver1 || !driver2) {
    return {
      title: "F1 Driver Telemetry Comparison",
      description: `Side-by-side ${SEASON_YEAR} Formula 1 driver telemetry and points comparison.`,
    };
  }

  const title = `${driver1.name} vs ${driver2.name} ${SEASON_YEAR} Telemetry`;
  const description = `Compare ${driver1.name} (${driver1.constructorName}) vs ${driver2.name} (${driver2.constructorName}): ${SEASON_YEAR} points, race wins, pace offset delta, and throttle aggression.`;

  return {
    title,
    description: description.slice(0, 160),
    alternates: { canonical: `${CANONICAL_BASE}/${pair}` },
    openGraph: { title: `${title} | Formula 1 Telemetry`, description, url: `${CANONICAL_BASE}/${pair}`, type: "website" },
  };
}

export default async function ComparePairPage({
  params,
}: {
  params: Promise<{ pair: string }>;
}) {
  const { pair } = await params;
  if (decodeURIComponent(pair).toLowerCase() === "bearman-vs-ocon") {
    permanentRedirect("/compare/bearman-vs-camara");
  }

  const { drivers } = await getLiveStandingsSnapshot();
  const pointsStarted = hasSeasonPointsStarted(drivers);
  const { meta, driver1, driver2 } = parseComparePair(pair, drivers);

  if (!driver1 || !driver2) {
    notFound();
  }

  const ptsDiff = driver1.seasonPoints - driver2.seasonPoints;
  const paceDiff = Number((driver1.speedOffset - driver2.speedOffset).toFixed(2));
  const leader = ptsDiff >= 0 ? driver1 : driver2;
  const canonicalUrl = `${CANONICAL_BASE}/${pair}`;

  const faqs = [
    {
      question: `Who is ahead in ${SEASON_YEAR} points: ${driver1.name} or ${driver2.name}?`,
      answer: pointsStarted
        ? `${leader.name} leads the ${SEASON_YEAR} championship standings between the two with ${leader.seasonPoints} points (P${leader.championshipRank}, ${leader.wins} wins) compared to ${(leader === driver1 ? driver2 : driver1).name}'s ${(leader === driver1 ? driver2 : driver1).seasonPoints} points.`
        : `Both ${driver1.name} and ${driver2.name} start the ${SEASON_YEAR} championship at 0 points ahead of Round 1 in Bahrain, with ${driver1.name} seeded P${driver1.championshipRank} and ${driver2.name} seeded P${driver2.championshipRank}.`,
    },
    {
      question: `How do ${driver1.name} and ${driver2.name} compare on telemetry pace offset?`,
      answer: `${driver1.name} holds a relative apex speed offset of ${driver1.speedOffset > 0 ? `+${driver1.speedOffset}` : driver1.speedOffset} km/h (throttle index ${driver1.throttleAggression}x) versus ${driver2.name}'s ${driver2.speedOffset > 0 ? `+${driver2.speedOffset}` : driver2.speedOffset} km/h (${driver2.throttleAggression}x).`,
    },
  ];

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.formula1telemetry.com" },
      { "@type": "ListItem", position: 2, name: "Compare", item: CANONICAL_BASE },
      { "@type": "ListItem", position: 3, name: `${driver1.name} vs ${driver2.name}`, item: canonicalUrl },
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

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 w-full">
        <div className="flex items-center justify-between">
          <Link href="/compare" className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Matchups</span>
          </Link>
          <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 hidden sm:flex items-center gap-2">
            <Link href="/" className="hover:text-zinc-300">Home</Link>
            <span>/</span>
            <Link href="/compare" className="hover:text-zinc-300">Compare</Link>
            <span>/</span>
            <span className="text-zinc-200">{driver1.code} vs {driver2.code}</span>
          </nav>
        </div>

        <header className="p-6 sm:p-8 rounded-2xl bg-carbon-900 border border-zinc-800 shadow-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="racing" className="text-xs font-mono">
              {meta?.category?.toUpperCase() || "HEAD-TO-HEAD TELEMETRY"}
            </Badge>
            <span className="text-xs font-mono text-zinc-400">
              {driver1.constructorName} vs {driver2.constructorName}
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white uppercase tracking-tight flex flex-wrap items-center gap-3">
            <span>{driver1.name}</span>
            <span className="text-racing-red font-mono text-2xl sm:text-3xl">VS</span>
            <span>{driver2.name}</span>
          </h1>

          <QuickAnswer
            question={`Who is leading the ${SEASON_YEAR} F1 comparison: ${driver1.name} or ${driver2.name}?`}
            answer={
              pointsStarted
                ? `In the ${SEASON_YEAR} World Championship, ${driver1.name} (${driver1.constructorName}) sits P${driver1.championshipRank} with ${driver1.seasonPoints} points and ${driver1.wins} wins, while ${driver2.name} (${driver2.constructorName}) ranks P${driver2.championshipRank} with ${driver2.seasonPoints} points and ${driver2.wins} wins. Telemetry pace offset stands at ${paceDiff >= 0 ? `+${paceDiff}` : paceDiff} km/h in favor of ${paceDiff >= 0 ? driver1.code : driver2.code}.`
                : `Entering the ${SEASON_YEAR} championship, ${driver1.name} (${driver1.constructorName}, seeded P${driver1.championshipRank}) and ${driver2.name} (${driver2.constructorName}, seeded P${driver2.championshipRank}) both begin at 0 points. Telemetry pace offset currently favors ${paceDiff >= 0 ? driver1.code : driver2.code} by ${Math.abs(paceDiff)} km/h.`
            }
          />
        </header>

        {/* Side-by-side Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono">
          {[driver1, driver2].map((d) => (
            <Card key={d.id} className="border-zinc-800 bg-carbon-900/90 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1.5 h-full" style={{ backgroundColor: d.teamColor }} />
              <CardContent className="p-5 pl-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xl font-black" style={{ color: d.teamColor }}>
                    #{d.number} {d.code}
                  </span>
                  <Badge variant="outline" className="text-xs text-amber-400 border-amber-500/40">
                    P{d.championshipRank}
                  </Badge>
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-white">{d.name}</h2>
                  <p className="text-xs text-zinc-400">{d.constructorName} • {d.country}</p>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800/80 text-xs">
                  <div>
                    <span className="text-[10px] text-zinc-500 block">POINTS</span>
                    <span className="font-bold text-white">{d.seasonPoints}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-500 block">WINS</span>
                    <span className="font-bold text-white">{d.wins}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-500 block">PACE OFFSET</span>
                    <span className="font-bold text-racing-cyan">
                      {d.speedOffset > 0 ? `+${d.speedOffset}` : d.speedOffset} km/h
                    </span>
                  </div>
                </div>
                <Link href={`/drivers/${d.id}`} className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white">
                  <span>View Full Profile</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Structured Comparison Table */}
        <section aria-label="Telemetry Head-to-Head Matrix" className="space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-racing-red" />
            <span>{SEASON_YEAR} Head-to-Head Comparison Matrix</span>
          </h2>
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-carbon-900 shadow-xl">
            <table className="w-full text-left font-mono text-xs">
              <caption className="sr-only">Side-by-side comparison of {driver1.name} and {driver2.name}</caption>
              <thead className="bg-zinc-950 text-zinc-400 uppercase text-[11px] border-b border-zinc-800">
                <tr>
                  <th className="py-2.5 px-4">Metric</th>
                  <th className="py-2.5 px-4">{driver1.name}</th>
                  <th className="py-2.5 px-4">{driver2.name}</th>
                  <th className="py-2.5 px-4 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Championship Points</td>
                  <td className="py-2.5 px-4">{driver1.seasonPoints} pts</td>
                  <td className="py-2.5 px-4">{driver2.seasonPoints} pts</td>
                  <td className="py-2.5 px-4 text-right text-amber-400 font-bold">
                    {ptsDiff >= 0 ? `+${ptsDiff}` : ptsDiff} pts
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Championship Position</td>
                  <td className="py-2.5 px-4">P{driver1.championshipRank}</td>
                  <td className="py-2.5 px-4">P{driver2.championshipRank}</td>
                  <td className="py-2.5 px-4 text-right">{Math.abs(driver1.championshipRank - driver2.championshipRank)} pos</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">{SEASON_YEAR} Race Wins</td>
                  <td className="py-2.5 px-4">{driver1.wins}</td>
                  <td className="py-2.5 px-4">{driver2.wins}</td>
                  <td className="py-2.5 px-4 text-right">{driver1.wins - driver2.wins} wins</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Apex Speed Offset</td>
                  <td className="py-2.5 px-4 text-racing-cyan">{driver1.speedOffset} km/h</td>
                  <td className="py-2.5 px-4 text-racing-cyan">{driver2.speedOffset} km/h</td>
                  <td className="py-2.5 px-4 text-right text-racing-cyan font-bold">
                    {paceDiff >= 0 ? `+${paceDiff}` : paceDiff} km/h
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-white">Throttle Aggression Index</td>
                  <td className="py-2.5 px-4 text-racing-red">{driver1.throttleAggression}x</td>
                  <td className="py-2.5 px-4 text-racing-red">{driver2.throttleAggression}x</td>
                  <td className="py-2.5 px-4 text-right">
                    {(driver1.throttleAggression - driver2.throttleAggression).toFixed(2)}x
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <ProMarketingCard
          title={`Overlay ${driver1.code} vs ${driver2.code} Live ${SEASON_YEAR} ECU Traces`}
          subtitle={`Unlock corner-by-corner Speed, Throttle, Brake, Gear, X-Mode active aero & Time Delta overlays for any ${SEASON_YEAR} Grand Prix session — $9.99/mo.`}
          contextTag={`${SEASON_YEAR} DUAL-DRIVER TELEMETRY`}
        />

        <article className="p-6 sm:p-8 rounded-2xl bg-carbon-900/60 border border-zinc-800 space-y-4 text-sm text-zinc-300 leading-relaxed">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-racing-red" />
            <span>Driving Style &amp; Lap Delta Telemetry Analysis</span>
          </h2>
          <p>
            Comparing <strong>{driver1.name}</strong> (#{driver1.number}, {driver1.constructorName}) against <strong>{driver2.name}</strong> (#{driver2.number}, {driver2.constructorName}) highlights distinct approaches to braking release and corner-exit traction under the {SEASON_YEAR} technical regulations. Across representative dry qualifying baselines, {driver1.name} records a calibrated pace offset of {driver1.speedOffset > 0 ? `+${driver1.speedOffset}` : driver1.speedOffset} km/h relative to the grid median, while {driver2.name} posts {driver2.speedOffset > 0 ? `+${driver2.speedOffset}` : driver2.speedOffset} km/h.
          </p>
          <p>
            In traction-limited acceleration zones exiting slow-speed hairpins, {driver1.name}&apos;s throttle pickup rate ({driver1.throttleAggression}x) versus {driver2.name}&apos;s ({driver2.throttleAggression}x) dictates early gear-sync deployment through gears 2 to 5, directly impacting end-of-straight speed trap totals and tyre thermal degradation over heavy-fuel Sunday stints.
          </p>
        </article>

        <FAQAccordion items={faqs} title={`${driver1.name} vs ${driver2.name} FAQ`} />
      </div>
    </>
  );
}
