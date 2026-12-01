/**
 * 25.4.8 — Temporal contract for calendar-based booking periods.
 *
 * Booking intervals keep exact half-open `Instant` endpoints, while the legacy
 * `on <date>` form and the closed reporting period are calendar `PlainDate`
 * values. Every conversion between those domains uses an explicit IANA timezone.
 *
 * @see docs/syntaxmesh/decisoes/043-temporal-api.md
 * @see docs/syntaxmesh/fases/fase-25-temporal-api.md (5.2)
 */

import { assertEquals, assertInstanceOf, assertThrows, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import {
  type BookingTail,
  isTemporalTail,
  legacyTail,
  overlapDays,
  tailOverlaps,
  valueInPeriod,
} from "../../src/model/booking-period.ts";
import { TjArgumentError, } from "../../src/model/errors.ts";
import {
  type Instant,
  type PlainDate,
  temporal,
} from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { parseTjDate, } from "../../src/time/temporal.ts";

function plainDate(value: string,): PlainDate {
  return temporal.PlainDate.from(value,);
}

function instant(value: string,): Instant {
  return temporal.Instant.from(value,);
}

function interval(start: string, end: string,): TimeInterval {
  return new TimeInterval(instant(start,), instant(end,),);
}

function tail(
  modifier: BookingTail["modifier"],
  intervals: TimeInterval[],
): BookingTail {
  return { modifier, intervals, };
}

describe("BookingPeriod Temporal contract", () => {
  it("uses PlainDate period bounds with an explicit timezone", () => {
    assertType<
      IsExact<
        typeof legacyTail,
        (date: PlainDate, timeZone: string,) => BookingTail
      >
    >(true,);
    assertType<
      IsExact<
        typeof overlapDays,
        (
          intervals: TimeInterval[],
          start: PlainDate | null,
          end: PlainDate | null,
          timeZone: string,
        ) => number
      >
    >(true,);
    assertType<
      IsExact<
        typeof tailOverlaps,
        (
          tail: BookingTail,
          start: PlainDate | null,
          end: PlainDate | null,
          timeZone: string,
        ) => boolean
      >
    >(true,);
    assertType<
      IsExact<
        typeof isTemporalTail,
        (tail: BookingTail, timeZone: string,) => boolean
      >
    >(true,);
    assertType<
      IsExact<
        typeof valueInPeriod,
        (
          value: number,
          tail: BookingTail,
          start: PlainDate | null,
          end: PlainDate | null,
          timeZone: string,
        ) => number
      >
    >(true,);
  });

  it("builds a legacy bare-date tail as one local calendar day", () => {
    const result = legacyTail(plainDate("2026-02-15",), "UTC",);

    assertEquals(result.modifier, "onstart",);
    assertEquals(result.intervals.length, 1,);
    const covered = result.intervals[0]!;
    assertInstanceOf(covered.start, temporal.Instant,);
    assertInstanceOf(covered.end, temporal.Instant,);
    assertEquals(covered.start.toString(), "2026-02-15T00:00:00Z",);
    assertEquals(covered.end.toString(), "2026-02-16T00:00:00Z",);
    assertEquals(isTemporalTail(result, "UTC",), false,);
  });

  it("uses local midnights across a DST day instead of a fixed 24 hours", () => {
    const result = legacyTail(plainDate("2026-03-08",), "America/New_York",);
    const covered = result.intervals[0]!;

    assertEquals(covered.start.toString(), "2026-03-08T05:00:00Z",);
    assertEquals(covered.end.toString(), "2026-03-09T04:00:00Z",);
    assertEquals(isTemporalTail(result, "America/New_York",), false,);
    assertEquals(
      overlapDays(
        [covered,],
        plainDate("2026-03-08",),
        plainDate("2026-03-08",),
        "America/New_York",
      ),
      1,
    );
  });

  it("keeps A - B intervals half-open at the exclusive end date", () => {
    const covered = interval(
      "2026-01-01T00:00:00Z",
      "2026-01-04T00:00:00Z",
    );

    assertEquals(
      overlapDays(
        [covered,],
        plainDate("2026-01-01",),
        plainDate("2026-01-04",),
        "UTC",
      ),
      3,
    );
    assertEquals(
      overlapDays(
        [covered,],
        plainDate("2026-01-04",),
        plainDate("2026-01-04",),
        "UTC",
      ),
      0,
    );
    assertEquals(
      tailOverlaps(
        tail("perday", [covered,],),
        plainDate("2026-01-04",),
        plainDate("2026-01-04",),
        "UTC",
      ),
      false,
    );
  });

  it("preserves per-day and distributed value semantics over PlainDate periods", () => {
    const covered = interval(
      "2026-01-01T00:00:00Z",
      "2026-01-04T00:00:00Z",
    );
    const perDay = tail("perday", [covered,],);

    assertEquals(
      valueInPeriod(
        100,
        perDay,
        plainDate("2026-01-01",),
        plainDate("2026-01-03",),
        "UTC",
      ),
      300,
    );
    assertEquals(
      valueInPeriod(
        100,
        perDay,
        plainDate("2026-01-04",),
        plainDate("2026-01-04",),
        "UTC",
      ),
      0,
    );

    const distributed = tail("distributed", [
      covered,
      interval("2026-02-01T00:00:00Z", "2026-02-03T00:00:00Z",),
    ],);
    assertEquals(
      valueInPeriod(
        500,
        distributed,
        plainDate("2026-01-01",),
        plainDate("2026-01-31",),
        "UTC",
      ),
      300,
    );
  });

  it("rejects legacy dates at the canonical boundary", () => {
    const legacy = parseTjDate("2026-02-15", "UTC",) as unknown as PlainDate;

    assertThrows(() => legacyTail(legacy, "UTC",), TjArgumentError,);
    assertThrows(
      () =>
        overlapDays(
          [],
          legacy,
          plainDate("2026-02-28",),
          "UTC",
        ),
      TjArgumentError,
    );
  });
});
