import { PRO_DRIVERS, ProDriver } from "@/lib/drivers";

export interface ComparePairMeta {
  slug: string;
  driver1Id: string;
  driver2Id: string;
  category: "Title Rivalry" | "Teammate Battle";
  headline: string;
}

export const COMPARE_PAIRS: ComparePairMeta[] = [
  {
    slug: "antonelli-vs-verstappen",
    driver1Id: "ant",
    driver2Id: "ver",
    category: "Title Rivalry",
    headline: "2027 Title Showdown: Telemetry, Pace Offset & Championship Delta",
  },
  {
    slug: "antonelli-vs-russell",
    driver1Id: "ant",
    driver2Id: "rus",
    category: "Teammate Battle",
    headline: "Mercedes W18 Teammate Telemetry Battle: Corner Exit vs Braking Consistency",
  },
  {
    slug: "hamilton-vs-leclerc",
    driver1Id: "ham",
    driver2Id: "lec",
    category: "Teammate Battle",
    headline: "Ferrari SF-27 Teammate Telemetry Comparison: Braking Precision vs Qualifying Pace",
  },
  {
    slug: "norris-vs-piastri",
    driver1Id: "nor",
    driver2Id: "pia",
    category: "Teammate Battle",
    headline: "McLaren MCL41 Teammate Telemetry Comparison: High-Speed Sweep & Tyre Life",
  },
  {
    slug: "verstappen-vs-hadjar",
    driver1Id: "ver",
    driver2Id: "had",
    category: "Teammate Battle",
    headline: "Red Bull RB23 Teammate Telemetry Battle: Trail-Braking vs Single-Lap Speed",
  },
  {
    slug: "verstappen-vs-norris",
    driver1Id: "ver",
    driver2Id: "nor",
    category: "Title Rivalry",
    headline: "Verstappen vs Norris Telemetry: Late Braking vs Corner-Carry Efficiency",
  },
  {
    slug: "verstappen-vs-hamilton",
    driver1Id: "ver",
    driver2Id: "ham",
    category: "Title Rivalry",
    headline: "Verstappen vs Hamilton: 2027 Championship Pace & Throttle Comparison",
  },
  {
    slug: "verstappen-vs-leclerc",
    driver1Id: "ver",
    driver2Id: "lec",
    category: "Title Rivalry",
    headline: "Verstappen vs Leclerc Telemetry: Apex Rotation vs Qualifying Aggression",
  },
  {
    slug: "antonelli-vs-hamilton",
    driver1Id: "ant",
    driver2Id: "ham",
    category: "Title Rivalry",
    headline: "Antonelli vs Hamilton Telemetry Comparison: Mercedes W18 vs Ferrari SF-27",
  },
  {
    slug: "antonelli-vs-norris",
    driver1Id: "ant",
    driver2Id: "nor",
    category: "Title Rivalry",
    headline: "Antonelli vs Norris Telemetry: Top Speed Efficiency vs Long-Stint Degradation",
  },
  {
    slug: "antonelli-vs-leclerc",
    driver1Id: "ant",
    driver2Id: "lec",
    category: "Title Rivalry",
    headline: "Antonelli vs Leclerc Telemetry: Sunday Consistency vs Street Circuit Qualifying",
  },
  {
    slug: "russell-vs-verstappen",
    driver1Id: "rus",
    driver2Id: "ver",
    category: "Title Rivalry",
    headline: "Russell vs Verstappen Telemetry: Braking Stability & Race Craft Comparison",
  },
  {
    slug: "russell-vs-hamilton",
    driver1Id: "rus",
    driver2Id: "ham",
    category: "Title Rivalry",
    headline: "Russell vs Hamilton 2027 Telemetry: Former Teammates Across Mercedes & Ferrari",
  },
  {
    slug: "lawson-vs-lindblad",
    driver1Id: "law",
    driver2Id: "lin",
    category: "Teammate Battle",
    headline: "Racing Bulls VCARB 04 Teammate Battle: Midfield Pace & Qualifying Metrics",
  },
  {
    slug: "gasly-vs-colapinto",
    driver1Id: "gas",
    driver2Id: "col",
    category: "Teammate Battle",
    headline: "Alpine A527 Teammate Telemetry Comparison: Straightline Speed vs Tyre Stints",
  },
  {
    slug: "bearman-vs-camara",
    driver1Id: "bea",
    driver2Id: "cam",
    category: "Teammate Battle",
    headline: "Haas VF-27 Teammate Comparison: Oliver Bearman vs Rookie Rafael Câmara",
  },
  {
    slug: "bortoleto-vs-hulkenberg",
    driver1Id: "bor",
    driver2Id: "hul",
    category: "Teammate Battle",
    headline: "Audi R27 Teammate Telemetry Comparison: Works Hybrid Pace Analysis",
  },
  {
    slug: "sainz-vs-albon",
    driver1Id: "sai",
    driver2Id: "alb",
    category: "Teammate Battle",
    headline: "Williams FW50 Teammate Telemetry Battle: High-Speed Trap vs Mid-Corner Balance",
  },
  {
    slug: "alonso-vs-stroll",
    driver1Id: "alo",
    driver2Id: "str",
    category: "Teammate Battle",
    headline: "Aston Martin Honda AMR27 Teammate Comparison: Throttle Trace & Race Pace",
  },
  {
    slug: "bottas-vs-perez",
    driver1Id: "bot",
    driver2Id: "per",
    category: "Teammate Battle",
    headline: "Cadillac F1 MAC-27 Teammate Comparison: 2027 Pace Benchmarks",
  },
];

function cleanSlugToken(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function resolveDriverByToken(
  token: string,
  list: ProDriver[] = PRO_DRIVERS
): ProDriver | undefined {
  const norm = cleanSlugToken(token);
  return list.find((d) => {
    const cleanName = cleanSlugToken(d.name);
    const last = cleanName.split(" ").pop() || "";
    return (
      d.id.toLowerCase() === norm ||
      d.code.toLowerCase() === norm ||
      last === norm ||
      cleanName.replace(/[^a-z0-9]+/g, "-") === norm ||
      cleanName.replace(/[^a-z0-9]+/g, "_") === norm
    );
  });
}

export function parseComparePair(
  pairParam: string,
  drivers: ProDriver[] = PRO_DRIVERS
): {
  meta?: ComparePairMeta;
  driver1?: ProDriver;
  driver2?: ProDriver;
} {
  const clean = cleanSlugToken(decodeURIComponent(pairParam));
  const preset = COMPARE_PAIRS.find((p) => p.slug === clean);
  if (preset) {
    return {
      meta: preset,
      driver1: resolveDriverByToken(preset.driver1Id, drivers),
      driver2: resolveDriverByToken(preset.driver2Id, drivers),
    };
  }

  const parts = clean.split("-vs-");
  if (parts.length !== 2) return {};
  const d1 = resolveDriverByToken(parts[0], drivers);
  const d2 = resolveDriverByToken(parts[1], drivers);
  if (!d1 || !d2 || d1.id === d2.id) return {};
  return { driver1: d1, driver2: d2 };
}
