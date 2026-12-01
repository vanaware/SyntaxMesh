/**
 * Wave D3 — temporal booking
 * (fase-14-c-onda-d-booking-sintaxe-nomenclatura.md §3.D3).
 *
 * A **charge** or **material** booking (stock included) is no longer pinned to a
 * single date and instead carries a **period** (a list of intervals) plus a
 * **modifier** that spreads the value over that period — the same vocabulary
 * used by allocation/planning
 * (`onstart`/`onend`/`perhour`/`perday`/`perweek`/`permonth`/`distributed`).
 *
 * Deliberate difference from `ExtendedCharge`/`distribution.ts`: a booking is a
 * **real** fact (money spent / material moved on calendar dates), not a forecast
 * over the task working schedule. The distribution is calendar-based (calendar
 * days covered by the intervals, with an exclusive end as in the parser),
 * without a `DistributionContext`. The *grammar* parser is shared (same
 * modifier literals); the math lives here, as the single source for charge,
 * material and stock.
 *
 * Compatibility: `on <date>` becomes a degenerate one-day interval with the
 * `onstart` modifier (`.isTemporal() === false`), and the consumers treat the
 * legacy booking exactly as before (same date filter, full value).
 */
import { TjArgumentError, } from "./errors.ts";
import {
  instantToZonedDateTime,
  type PlainDate,
  plainDateToZonedDateTime,
  temporal,
  validateTimeZone,
  zonedDateTimeToPlainDate,
} from "../time/temporal.ts";
import { TimeInterval, } from "../time/time-interval.ts";

/**
 * Distribution vocabulary of a booking (the same literals used by allocation).
 */
export type BookingModifier =
  | "onstart"
  | "onend"
  | "perhour"
  | "perday"
  | "perweek"
  | "permonth"
  | "distributed";

/** Period + modifier of a booking (charge or material/stock). */
export interface BookingTail {
  /** How the value is spread over `intervals`. */
  modifier: BookingModifier;
  /** Periods the booking covers. */
  intervals: TimeInterval[];
}

function validatePlainDateBound(value: PlainDate | null, name: string,): void {
  if (value !== null && !(value instanceof temporal.PlainDate)) {
    throw new TjArgumentError(`Booking period ${name} must be a PlainDate`,);
  }
}

/** Inclusive number of calendar dates from `lo` through `hi`. */
function inclusiveDayCount(lo: PlainDate, hi: PlainDate,): number {
  if (temporal.PlainDate.compare(lo, hi,) > 0) return 0;
  return lo.until(hi, { largestUnit: "day", },).days + 1;
}

/**
 * Legacy tail built from `on <date>`: one local calendar-day interval with the
 * `onstart` modifier. The interval keeps exact `Instant` endpoints, so DST days
 * are not assumed to last 24 hours.
 *
 * @param date Date of the legacy `on` clause.
 * @param timeZone Explicit IANA timezone used to resolve local midnights.
 */
export function legacyTail(date: PlainDate, timeZone: string,): BookingTail {
  if (!(date instanceof temporal.PlainDate)) {
    throw new TjArgumentError("Legacy booking date must be a PlainDate",);
  }
  const zone = validateTimeZone(timeZone,);
  const start = plainDateToZonedDateTime(date, zone,).toInstant();
  const end = plainDateToZonedDateTime(
    date.add({ days: 1, },),
    zone,
  ).toInstant();
  return {
    modifier: "onstart",
    intervals: [new TimeInterval(start, end,),],
  };
}

/**
 * Calendar-date range covered by a half-open interval in the project timezone.
 * The exclusive end is represented by the final nanosecond it excludes, which
 * keeps an end at local midnight on the preceding calendar date.
 */
function ivDayRange(
  interval: TimeInterval,
  timeZone: string,
): [PlainDate, PlainDate,] {
  const lo = zonedDateTimeToPlainDate(
    instantToZonedDateTime(interval.start, timeZone,),
  );
  const hi = zonedDateTimeToPlainDate(
    instantToZonedDateTime(
      interval.end.subtract({ nanoseconds: 1, },),
      timeZone,
    ),
  );
  return [lo, hi,];
}

/** Calendar days covered by the interval (0 when empty). */
function daysOf(interval: TimeInterval, timeZone: string,): number {
  const [lo, hi,] = ivDayRange(interval, timeZone,);
  return inclusiveDayCount(lo, hi,);
}

/**
 * Days of overlap between `intervals` (exclusive end) and the closed period
 * `[start, end]` (inclusive on both ends).
 *
 * A missing half of the period does not clip the interval: without `start` the
 * floor is the interval start itself; without `end` the ceiling is the interval
 * end.
 *
 * @param intervals Periods of the booking.
 * @param start Period start, or `null` for no lower bound.
 * @param end Period end, or `null` for no upper bound.
 * @param timeZone Explicit IANA timezone used for calendar-date conversion.
 */
export function overlapDays(
  intervals: TimeInterval[],
  start: PlainDate | null,
  end: PlainDate | null,
  timeZone: string,
): number {
  validateTimeZone(timeZone,);
  validatePlainDateBound(start, "start",);
  validatePlainDateBound(end, "end",);
  let days = 0;
  for (const iv of intervals) {
    const [lo, hi,] = ivDayRange(iv, timeZone,);
    const a = start !== null && temporal.PlainDate.compare(lo, start,) < 0
      ? start
      : lo;
    const b = end !== null && temporal.PlainDate.compare(hi, end,) > 0
      ? end
      : hi;
    days += inclusiveDayCount(a, b,);
  }
  return days;
}

/**
 * Whether any interval crosses the closed period `[start, end]`.
 *
 * @param tail Booking period.
 * @param start Period start, or `null` for no lower bound.
 * @param end Period end, or `null` for no upper bound.
 * @param timeZone Explicit IANA timezone used for calendar-date conversion.
 */
export function tailOverlaps(
  tail: BookingTail,
  start: PlainDate | null,
  end: PlainDate | null,
  timeZone: string,
): boolean {
  return overlapDays(tail.intervals, start, end, timeZone,) > 0;
}

/**
 * Whether the tail expresses anything beyond the legacy point
 * (`on <date>` ≡ a punctual onstart).
 *
 * Consumers use this to keep the old path untouched.
 *
 * @param tail Booking period.
 * @param timeZone Explicit IANA timezone used for calendar-date conversion.
 */
export function isTemporalTail(tail: BookingTail, timeZone: string,): boolean {
  validateTimeZone(timeZone,);
  if (tail.modifier !== "onstart") return true;
  return tail.intervals.some((iv,) => daysOf(iv, timeZone,) > 1);
}

/**
 * Part of `value` that falls inside the closed period `[start, end]` under the
 * modifier.
 *
 * Without a period the full value is returned. A legacy booking (punctual
 * onstart) returns the full value when the point is inside the period and 0
 * outside — consistent with the old filter.
 *
 * @param value Amount booked.
 * @param tail Booking period.
 * @param start Period start, or `null` for the full value.
 * @param end Period end, or `null` for the full value.
 * @param timeZone Explicit IANA timezone used for calendar-date conversion.
 */
export function valueInPeriod(
  value: number,
  tail: BookingTail,
  start: PlainDate | null,
  end: PlainDate | null,
  timeZone: string,
): number {
  validateTimeZone(timeZone,);
  validatePlainDateBound(start, "start",);
  validatePlainDateBound(end, "end",);
  if (start === null || end === null) return value;
  const days = overlapDays(tail.intervals, start, end, timeZone,);
  if (days === 0) return 0;
  switch (tail.modifier) {
    case "onstart": {
      // Full value if the first covered day of any interval falls in the
      // period.
      const hit = tail.intervals.some((iv,) => {
        const [lo,] = ivDayRange(iv, timeZone,);
        return temporal.PlainDate.compare(lo, start,) >= 0 &&
          temporal.PlainDate.compare(lo, end,) <= 0;
      },);
      return hit ? value : 0;
    }
    case "onend": {
      // Full value if the last covered day of any interval falls in the
      // period (exclusive end ⇒ the covered day is the final nanosecond).
      const hit = tail.intervals.some((iv,) => {
        const [, hi,] = ivDayRange(iv, timeZone,);
        return temporal.PlainDate.compare(hi, start,) >= 0 &&
          temporal.PlainDate.compare(hi, end,) <= 0;
      },);
      return hit ? value : 0;
    }
    case "perday":
      return value * days;
    case "perhour":
      return value * 24 * days;
    case "perweek":
      return value * days / 7;
    case "permonth":
      return value * days / 30;
    case "distributed": {
      const total = tail.intervals.reduce(
        (sum, iv,) => sum + daysOf(iv, timeZone,),
        0,
      );
      return total <= 0 ? 0 : value * days / total;
    }
  }
}
