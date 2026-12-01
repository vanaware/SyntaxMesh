import { describe, it, } from "@std/testing/bdd";
import { assertEquals, } from "@std/assert";
import {
  coerceToZonedDateTime,
  formatTemporal,
  instantToZonedDateTime,
  parseDateTime,
  parseInstant,
  plainDateToZonedDateTime,
  temporal,
  zonedAddSeconds,
  zonedDayStart,
  zonedLessThan,
  zonedMonthStart,
  zonedQuarterStart,
  zonedSecondsDiff,
  zonedStep,
  zonedWeekStart,
  zonedYearStart,
} from "../../src/time/temporal.ts";

/**
 * 25.6.2 — canonical report/calendar boundary formatters added to
 * `temporal.ts`. When they were introduced they were proven behavior-identical
 * to the legacy calendar operations they replace (parity gate, whole-
 * second resolution = the legacy storage granularity).
 *
 * After the 25.8 cutover the legacy time class is retired, so this suite is a
 * regression lock: each anchor's expected epoch-second boundary is the value the
 * legacy oracle produced at cutover (verified identical to the canonical helper
 * for every operation before the class was removed). Feeding a wrong helper
 * implementation now fails here. No global timezone state is touched — every
 * value is resolved against the explicit anchor zone.
 */

const TZ = "America/New_York";

// Instants span a plain winter day, a sub-minute time, the 2026-03-08 spring
// forward, the 2026-11-01 fall back, and a year boundary — all in New York.
const ANCHORS = [
  "2026-01-01T05:00:00Z",
  "2026-02-28T17:30:45Z",
  "2026-03-08T12:00:00Z",
  "2026-06-21T04:00:00Z",
  "2026-11-01T12:00:00Z",
  "2026-12-31T23:30:00Z",
];

/** Calendar boundaries (epoch seconds) captured from the legacy oracle at cutover. */
const EXPECTED: Record<
  string,
  {
    day: number;
    wkMon: number;
    wkSun: number;
    mo: number;
    qt: number;
    yr: number;
    stepHour: number;
    stepDay: number;
    stepWeek: number;
    stepMonth: number;
    stepQuarter: number;
    stepYear: number;
  }
> = {
  "2026-01-01T05:00:00Z": {
    day: 1767243600,
    wkMon: 1766984400,
    wkSun: 1766898000,
    mo: 1767243600,
    qt: 1767243600,
    yr: 1767243600,
    stepHour: 1767247200,
    stepDay: 1767330000,
    stepWeek: 1767848400,
    stepMonth: 1769922000,
    stepQuarter: 1775016000,
    stepYear: 1798779600,
  },
  "2026-02-28T17:30:45Z": {
    day: 1772254800,
    wkMon: 1771822800,
    wkSun: 1771736400,
    mo: 1769922000,
    qt: 1767243600,
    yr: 1767243600,
    stepHour: 1772303445,
    stepDay: 1772386245,
    stepWeek: 1772904645,
    stepMonth: 1774715445,
    stepQuarter: 1779985845,
    stepYear: 1803835845,
  },
  "2026-03-08T12:00:00Z": {
    day: 1772946000,
    wkMon: 1772427600,
    wkSun: 1772946000,
    mo: 1772341200,
    qt: 1767243600,
    yr: 1767243600,
    stepHour: 1772974800,
    stepDay: 1773057600,
    stepWeek: 1773576000,
    stepMonth: 1775649600,
    stepQuarter: 1780920000,
    stepYear: 1804510800,
  },
  "2026-06-21T04:00:00Z": {
    day: 1782014400,
    wkMon: 1781496000,
    wkSun: 1782014400,
    mo: 1780286400,
    qt: 1775016000,
    yr: 1767243600,
    stepHour: 1782018000,
    stepDay: 1782100800,
    stepWeek: 1782619200,
    stepMonth: 1784606400,
    stepQuarter: 1789963200,
    stepYear: 1813550400,
  },
  "2026-11-01T12:00:00Z": {
    day: 1793505600,
    wkMon: 1792987200,
    wkSun: 1793505600,
    mo: 1793505600,
    qt: 1790827200,
    yr: 1767243600,
    stepHour: 1793538000,
    stepDay: 1793620800,
    stepWeek: 1794139200,
    stepMonth: 1796126400,
    stepQuarter: 1801483200,
    stepYear: 1825066800,
  },
  "2026-12-31T23:30:00Z": {
    day: 1798693200,
    wkMon: 1798434000,
    wkSun: 1798347600,
    mo: 1796101200,
    qt: 1790827200,
    yr: 1767243600,
    stepHour: 1798763400,
    stepDay: 1798846200,
    stepWeek: 1799364600,
    stepMonth: 1801438200,
    stepQuarter: 1806532200,
    stepYear: 1830295800,
  },
};

/**
 * Whole-second resolution of any temporal shape, matching the legacy
 * storage. Accepts a `ZonedDateTime` (which exposes `toInstant`) or a bare
 * `Instant`.
 */
function secs(value: unknown,): number {
  const holder = value as { toInstant?: () => { epochMilliseconds: number } };
  const instant = typeof holder.toInstant === "function"
    ? holder.toInstant()
    : (value as { epochMilliseconds: number });
  return Math.floor(instant.epochMilliseconds / 1000,);
}

function zoned(anchor: string,): ReturnType<typeof instantToZonedDateTime> {
  return instantToZonedDateTime(parseInstant(anchor,), TZ,);
}

describe("Canonical calendar boundary formatters (25.6.2)", () => {
  it("zonedDayStart lands on the cutover midnight boundary", () => {
    for (const a of ANCHORS) {
      assertEquals(secs(zonedDayStart(zoned(a,),),), EXPECTED[a]!.day,);
    }
  });

  it("zonedWeekStart matches the Monday/Sunday boundaries (both starts)", () => {
    for (const a of ANCHORS) {
      assertEquals(
        secs(zonedWeekStart(zoned(a,), true,),),
        EXPECTED[a]!.wkMon,
      );
      assertEquals(
        secs(zonedWeekStart(zoned(a,), false,),),
        EXPECTED[a]!.wkSun,
      );
    }
  });

  it("month/quarter/year starts match the cutover boundaries", () => {
    for (const a of ANCHORS) {
      assertEquals(secs(zonedMonthStart(zoned(a,),),), EXPECTED[a]!.mo,);
      assertEquals(secs(zonedQuarterStart(zoned(a,),),), EXPECTED[a]!.qt,);
      assertEquals(secs(zonedYearStart(zoned(a,),),), EXPECTED[a]!.yr,);
    }
  });

  it("zonedStep matches the cutover same-time-next boundaries across DST", () => {
    const units = [
      ["hour", "stepHour",],
      ["day", "stepDay",],
      ["week", "stepWeek",],
      ["month", "stepMonth",],
      ["quarter", "stepQuarter",],
      ["year", "stepYear",],
    ] as const;
    for (const a of ANCHORS) {
      for (const [unit, key,] of units) {
        assertEquals(secs(zonedStep(zoned(a,), unit,),), EXPECTED[a]![key],);
      }
    }
  });

  it("zonedSecondsDiff matches the cutover diff", () => {
    assertEquals(
      zonedSecondsDiff(zoned(ANCHORS[0]!,), zoned(ANCHORS[1]!,),),
      -5056245,
    );
    assertEquals(
      zonedSecondsDiff(
        parseInstant(ANCHORS[4]!,),
        parseInstant(ANCHORS[2]!,),
      ),
      20563200,
    );
    // Guard against the vacuous undefined===undefined case.
    assertEquals(
      Number.isNaN(
        zonedSecondsDiff(zoned(ANCHORS[0]!,), zoned(ANCHORS[1]!,),),
      ),
      false,
    );
  });

  it("zonedSecondsDiff preserves the fractional chart margin", () => {
    // RUBY-COMPAT-FIX (`table-report.ts`): an odd chart margin carries .5s
    // through `addSeconds`, and the diffs/comparisons downstream keep the
    // fraction exactly like the legacy float seconds do.
    const base = zoned(ANCHORS[0]!,);
    const shifted = zonedAddSeconds(base, 5400.5,);
    assertEquals(zonedSecondsDiff(shifted, base,), 5400.5,);
    // The half-second shifts the comparison boundaries as well.
    assertEquals(zonedLessThan(shifted, zonedAddSeconds(base, 5401,),), true,);
    assertEquals(zonedLessThan(shifted, zonedAddSeconds(base, 5400,),), false,);
  });

  it("coerceToZonedDateTime normalizes every canonical shape", () => {
    const instant = parseInstant("2026-06-15T14:30:45Z",);
    assertEquals(
      secs(coerceToZonedDateTime(instant, TZ,),),
      secs(instantToZonedDateTime(instant, TZ,),),
    );
    const day = temporal.PlainDate.from("2026-06-15",);
    assertEquals(
      secs(coerceToZonedDateTime(day, TZ,),),
      secs(plainDateToZonedDateTime(day, TZ,),),
    );
    const zdt = parseDateTime("2026-06-15-10:30:45", TZ,);
    assertEquals(coerceToZonedDateTime(zdt, TZ,), zdt,);
  });

  it("day start lands on local midnight regardless of source time", () => {
    const zdt = parseDateTime("2026-03-15-14:30:45", TZ,);
    assertEquals(
      formatTemporal(zonedDayStart(zdt,), "%Y-%m-%d %H:%M:%S",),
      "2026-03-15 00:00:00",
    );
  });
});
