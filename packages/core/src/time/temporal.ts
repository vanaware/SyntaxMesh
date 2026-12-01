import { Temporal as PolyfillTemporal, } from "@js-temporal/polyfill";
import { TjArgumentError, } from "../model/errors.ts";
import { compat, } from "../compat.ts";

const nativeTemporal = globalThis.Temporal;

/** Calendar date without a timezone. */
export type PlainDate = PolyfillTemporal.PlainDate;
/** Local date and time without a timezone. */
export type PlainDateTime = PolyfillTemporal.PlainDateTime;
/** Local time of day without a date or timezone. */
export type PlainTime = PolyfillTemporal.PlainTime;
/** Date and time tied to an explicit IANA timezone. */
export type ZonedDateTime = PolyfillTemporal.ZonedDateTime;
/** Absolute point on the timeline. */
export type Instant = PolyfillTemporal.Instant;
/** Calendar-aware duration. */
export type Duration = PolyfillTemporal.Duration;

/** Public Temporal runtime contract shared by native and fallback implementations. */
export interface TemporalRuntime {
  /** Calendar-date constructor. */
  PlainDate: {
    new (...args: unknown[]): PlainDate;
    from(value: string,): PlainDate;
    compare(a: PlainDate, b: PlainDate,): number;
  };
  /** Local date-time constructor. */
  PlainDateTime: {
    new (...args: unknown[]): PlainDateTime;
    from(value: string | PlainDate,): PlainDateTime;
  };
  /** Local-time constructor. */
  PlainTime: {
    new (...args: unknown[]): PlainTime;
    from(value: string,): PlainTime;
    compare(a: PlainTime, b: PlainTime,): number;
  };
  /** Zoned date-time constructor. */
  ZonedDateTime: {
    new (...args: unknown[]): ZonedDateTime;
    from(value: string,): ZonedDateTime;
  };
  /** Absolute-time constructor. */
  Instant: {
    new (...args: unknown[]): Instant;
    from(value: string,): Instant;
    fromEpochMilliseconds(epochMilliseconds: number,): Instant;
    compare(a: Instant, b: Instant,): number;
  };
  /** Runtime clock. */
  Now: {
    instant(): Instant;
  };
  /** Duration constructor. */
  Duration: {
    new (...args: unknown[]): Duration;
    from(value: {
      years?: number;
      months?: number;
      weeks?: number;
      days?: number;
      hours?: number;
      minutes?: number;
      seconds?: number;
      milliseconds?: number;
      microseconds?: number;
      nanoseconds?: number;
    },): Duration;
  };
}

/** The single Temporal runtime used by the core. */
export const temporal: TemporalRuntime = (nativeTemporal ??
  PolyfillTemporal) as TemporalRuntime;

if (!temporal) {
  throw new Error("No Temporal implementation available",);
}

/** Units accepted by duration totals. */
export type DurationTotalUnit =
  | "years"
  | "months"
  | "weeks"
  | "days"
  | "hours"
  | "minutes"
  | "seconds"
  | "milliseconds"
  | "microseconds"
  | "nanoseconds";

const dstOptions = {
  disambiguation: "compatible",
  offset: "prefer",
} as const;

const MIN_TJP_YEAR = 1970;
const MAX_TJP_YEAR = 2035;

function validateTjYear(year: number,): void {
  if (year < MIN_TJP_YEAR || year > MAX_TJP_YEAR) {
    throw new Error(
      `Year ${year} out of range (${MIN_TJP_YEAR} - ${MAX_TJP_YEAR})`,
    );
  }
}

function invalidTemporalValue(value: string, error: unknown,): TjArgumentError {
  const detail = error instanceof Error ? error.message : String(error,);
  return new TjArgumentError(`Invalid temporal value '${value}': ${detail}`,);
}

function validateClockTime(time: string,): void {
  const [hour = 0, minute = 0, second = 0,] = time.split(":",).map(Number,);
  if (hour > 23 || minute > 59 || second > 59) {
    throw new Error(`Invalid clock time '${time}'`,);
  }
}

function normalizeTjDate(value: string,): string {
  const match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/,);
  if (!match) {
    throw new Error("Expected YYYY-MM-DD",);
  }
  return `${match[1]}-${match[2]!.padStart(2, "0",)}-${
    match[3]!.padStart(2, "0",)
  }`;
}

function normalizeTjTime(value: string,): string {
  return value.split(":",).map((part,) => part.padStart(2, "0",)).join(":",);
}

/** IANA timezones already validated for this process. An IANA identifier's
 * validity is stable for the runtime lifetime, so re-probing with a throwaway
 * `toZonedDateTimeISO` on every date construction is redundant work — it
 * roughly doubles the cost of the Temporal hot paths (parse/schedule/query),
 * measured for the 25.8.8 performance gate. */
const validatedTimeZones = new Set<string>();

/** Validates and returns an explicit IANA project timezone. */
export function validateTimeZone(timeZone: string,): string {
  if (validatedTimeZones.has(timeZone,)) {
    return timeZone;
  }
  try {
    if (/^[+-]\d{2}:?\d{2}$/.test(timeZone,)) {
      throw new Error("Project timezone must be an IANA identifier",);
    }
    temporal.Instant.fromEpochMilliseconds(0,).toZonedDateTimeISO(timeZone,);
  } catch (error) {
    throw invalidTemporalValue(timeZone, error,);
  }
  validatedTimeZones.add(timeZone,);
  return timeZone;
}

/** Applies the deterministic gap/fold policy to an explicit local date-time. */
export function plainDateTimeToZonedDateTime(
  dateTime: PlainDateTime,
  timeZone: string,
): ZonedDateTime {
  const zone = validateTimeZone(timeZone,);
  try {
    return dateTime.toZonedDateTime(zone, dstOptions,);
  } catch (error) {
    throw invalidTemporalValue(dateTime.toString(), error,);
  }
}

/** Parses a TJP calendar date without consulting the host timezone. */
export function parseDate(value: string,): PlainDate {
  try {
    const date = temporal.PlainDate.from(normalizeTjDate(value,),);
    validateTjYear(date.year,);
    return date;
  } catch (error) {
    throw invalidTemporalValue(value, error,);
  }
}

/** Parses a TJP local date-time in the explicit project timezone. */
export function parseDateTime(value: string, timeZone: string,): ZonedDateTime {
  try {
    const match = value.match(
      /^(\d{4}-\d{1,2}-\d{1,2})-(\d{1,2}:\d{1,2}(?::\d{1,2})?)$/,
    );
    if (!match) {
      throw new Error("Expected YYYY-MM-DD-HH:MM[:SS]",);
    }

    const date = normalizeTjDate(match[1]!,);
    const time = normalizeTjTime(match[2]!,);
    validateClockTime(time,);
    const dateTime = temporal.PlainDateTime.from(`${date}T${time}`,);
    validateTjYear(dateTime.year,);
    return plainDateTimeToZonedDateTime(dateTime, timeZone,);
  } catch (error) {
    throw invalidTemporalValue(value, error,);
  }
}

/** Parses an ISO instant or a TJP date-time with a fixed UTC offset. */
export function parseInstant(value: string,): Instant {
  try {
    if (/^\d{4}-\d{2}-\d{2}T/.test(value,)) {
      validateTjYear(Number(value.slice(0, 4,),),);
      return temporal.Instant.from(value,);
    }

    const match = value.match(
      /^(\d{4}-\d{1,2}-\d{1,2})-(\d{1,2}:\d{1,2}(?::\d{1,2})?)(?:-)?([+-]\d{4})$/,
    );
    if (!match) {
      throw new Error("Expected an ISO instant or a fixed-offset date-time",);
    }

    const date = normalizeTjDate(match[1]!,);
    const time = normalizeTjTime(match[2]!,);
    const offset = match[3]!;
    validateTjYear(Number(date.slice(0, 4,),),);
    validateClockTime(time,);
    const hours = Number(offset.slice(1, 3,),);
    const minutes = Number(offset.slice(3, 5,),);
    const sign = offset[0] === "-" ? -1 : 1;
    const offsetMinutes = sign * (hours * 60 + minutes);
    if (minutes > 59) {
      throw new TjArgumentError(
        `Time zone adjustment minute out of range (0 - 59) but is ${minutes}`,
      );
    }
    if (offsetMinutes < -12 * 60 || offsetMinutes > 14 * 60) {
      throw new TjArgumentError(
        `Time zone adjustment out of range (-1200 - +1400} but is ${offset})`,
      );
    }

    const normalizedOffset = `${offset[0]}${String(hours,).padStart(2, "0",)}:${
      String(minutes,).padStart(2, "0",)
    }`;
    return temporal.Instant.from(`${date}T${time}${normalizedOffset}`,);
  } catch (error) {
    if (error instanceof TjArgumentError) {
      throw error;
    }
    throw invalidTemporalValue(value, error,);
  }
}

/**
 * Canonical replacement for `LegacyTime.fromString`: parses a TJP
 * `YYYY-MM-DD[-hh:mm[:ss]][-±hhmm]` date into a `ZonedDateTime` resolved
 * against an EXPLICIT project timezone (never the process-global
 * `currentTimeZone`). A fixed-offset form becomes its absolute instant viewed
 * in `timeZone`, so the instant is unchanged and the offset wins over the
 * project zone — byte-equivalent to the legacy parser for value purposes.
 */
export function parseTjDate(
  value: string,
  timeZone: string,
): ZonedDateTime {
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(value,)) {
    return plainDateToZonedDateTime(parseDate(value,), timeZone,);
  }
  if (/^\d{4}-\d{1,2}-\d{1,2}-\d{1,2}:\d{1,2}(?::\d{1,2})?$/.test(value,)) {
    return parseDateTime(value, timeZone,);
  }
  if (/^\d{4}-\d{1,2}-\d{1,2}T\d{1,2}:\d{1,2}(?::\d{1,2})?$/.test(value,)) {
    return parseDateTime(value.replace("T", "-",), timeZone,);
  }
  if (
    /^\d{4}-\d{1,2}-\d{1,2}-\d{1,2}:\d{1,2}(?::\d{1,2})?-?[+-]\d{4}$/.test(
      value,
    )
  ) {
    return instantToZonedDateTime(parseInstant(value,), timeZone,);
  }
  throw new TjArgumentError(`Invalid date format: ${value}`,);
}

/** Converts a calendar date to midnight in the explicit project timezone. */
export function plainDateToZonedDateTime(
  date: PlainDate,
  timeZone: string,
): ZonedDateTime {
  try {
    const dateTime = temporal.PlainDateTime.from(
      `${date.toString()}T00:00:00`,
    );
    return plainDateTimeToZonedDateTime(dateTime, timeZone,);
  } catch (error) {
    throw invalidTemporalValue(date.toString(), error,);
  }
}

/** Converts a zoned value to absolute time without changing its instant. */
export function zonedDateTimeToInstant(value: ZonedDateTime,): Instant {
  return value.toInstant();
}

/** Normalizes an absolute or zoned temporal value to an absolute instant. */
export function toInstant(value: ZonedDateTime | Instant,): Instant {
  return "toInstant" in value ? value.toInstant() : value;
}

/** Converts absolute time to a zoned value in the explicit project timezone. */
export function instantToZonedDateTime(
  instant: Instant,
  timeZone: string,
): ZonedDateTime {
  const zone = validateTimeZone(timeZone,);
  try {
    return instant.toZonedDateTimeISO(zone,);
  } catch (error) {
    throw invalidTemporalValue(instant.toString(), error,);
  }
}

/** Returns the calendar date observed in the value's explicit timezone. */
export function zonedDateTimeToPlainDate(value: ZonedDateTime,): PlainDate {
  return value.toPlainDate();
}

// ---------------------------------------------------------------------------
// Report/calendar boundary formatters (25.6.2)
//
// These are the canonical replacements for the `LegacyTime` calendar operations the
// report, Gantt, ChartPlotter and iCalendar code still leans on. They operate on
// canonical `ZonedDateTime`/`Instant`/`PlainDate` values with an EXPLICIT
// timezone (never the global `currentTimeZone`), so a subsystem can drop
// `LegacyTime` without touching global state. Legacy `LegacyTime` inputs are normalized
// upstream through the single sanctioned adapter `queryDateFromLegacy`; nothing
// here imports `LegacyTime` (that would be a cycle back into this module).
// ---------------------------------------------------------------------------

/**
 * Coerce a canonical report date value to a `ZonedDateTime` in `timeZone`.
 * A `PlainDate` becomes local midnight; an `Instant` becomes its zoned
 * equivalent; a `ZonedDateTime` is returned unchanged.
 */
export function coerceToZonedDateTime(
  value: ZonedDateTime | Instant | PlainDate,
  timeZone: string,
): ZonedDateTime {
  if ("timeZoneId" in value) return value;
  if ("epochNanoseconds" in value) {
    return instantToZonedDateTime(value, timeZone,);
  }
  return plainDateToZonedDateTime(value, timeZone,);
}

/** Local midnight (start of the calendar day) of `value`. */
export function zonedDayStart(value: ZonedDateTime,): ZonedDateTime {
  return plainDateToZonedDateTime(value.toPlainDate(), value.timeZoneId,);
}

/**
 * Beginning of the week containing `value`, at local midnight. With
 * `weekStartsMonday` the week starts on Monday, otherwise on Sunday — matching
 * the legacy `LegacyTime#beginOfWeek` contract the calendar columns rely on.
 */
export function zonedWeekStart(
  value: ZonedDateTime,
  weekStartsMonday: boolean = true,
): ZonedDateTime {
  const date = value.toPlainDate();
  const iso = date.dayOfWeek; // ISO: 1 = Monday .. 7 = Sunday
  const offset = weekStartsMonday ? (iso - 1 + 7) % 7 : iso % 7;
  const start = date.subtract({ days: offset, },);
  return plainDateToZonedDateTime(start, value.timeZoneId,);
}

/** First day of `value`'s month at local midnight. */
export function zonedMonthStart(value: ZonedDateTime,): ZonedDateTime {
  const start = value.toPlainDate().with({ day: 1, },);
  return plainDateToZonedDateTime(start, value.timeZoneId,);
}

/** First day of `value`'s calendar quarter at local midnight. */
export function zonedQuarterStart(value: ZonedDateTime,): ZonedDateTime {
  const date = value.toPlainDate();
  const month = Math.floor((date.month - 1) / 3,) * 3 + 1;
  const start = temporal.PlainDate.from(
    `${date.year}-${String(month,).padStart(2, "0",)}-01`,
  );
  return plainDateToZonedDateTime(start, value.timeZoneId,);
}

/** First day of `value`'s year at local midnight. */
export function zonedYearStart(value: ZonedDateTime,): ZonedDateTime {
  const date = value.toPlainDate();
  const start = temporal.PlainDate.from(`${date.year}-01-01`,);
  return plainDateToZonedDateTime(start, value.timeZoneId,);
}

/** Signed difference `a - b` in seconds, mirroring the legacy report `diff`. */
export function zonedSecondsDiff(
  a: ZonedDateTime | Instant,
  b: ZonedDateTime | Instant,
): number {
  // `LegacyTime#diff` subtracts the stored seconds, and `addSeconds` keeps
  // fractional seconds (the documented half-second chart margin,
  // RUBY-COMPAT-FIX in `table-report.ts`), so the diff is derived from
  // milliseconds: exact for whole seconds and preserves fractions. It must not
  // floor each side independently — that would drop the `.5` margin and shift
  // every pixel position derived from the chart period.
  return (toInstant(a,).epochMilliseconds - toInstant(b,).epochMilliseconds) /
    1000;
}

/**
 * Advance `value` to the same local wall-clock time in the next calendar
 * interval. Hours advance absolute time; day/week/month/quarter/year preserve
 * the wall-clock time across DST, like the legacy `LegacyTime#sameTimeNext*` family.
 */
export function zonedStep(
  value: ZonedDateTime,
  unit: "hour" | "day" | "week" | "month" | "quarter" | "year",
): ZonedDateTime {
  switch (unit) {
    case "hour":
      return value.add({ hours: 1, },);
    case "day":
      return value.add({ days: 1, },);
    case "week":
      return value.add({ weeks: 1, },);
    case "month":
      return value.add({ months: 1, },);
    case "quarter":
      return value.add({ months: 3, },);
    case "year":
      return value.add({ years: 1, },);
  }
}

/** Local start of the hour containing `value` (zero minutes and seconds). */
export function zonedHourStart(value: ZonedDateTime,): ZonedDateTime {
  return value.with({ minute: 0, second: 0, nanosecond: 0, },);
}

/**
 * Advance `value` by an absolute (fixed-duration) number of seconds, keeping
 * its timezone. Replaces `LegacyTime#addSeconds` at report and chart boundaries;
 * fractions resolve at millisecond granularity like the legacy whole-second
 * storage.
 */
export function zonedAddSeconds(
  value: ZonedDateTime,
  seconds: number,
): ZonedDateTime {
  // `LegacyTime` kept float seconds; resolve fractions at millisecond granularity.
  const deltaMs = Math.round(seconds * 1000,);
  return instantToZonedDateTime(
    temporal.Instant.fromEpochMilliseconds(
      value.toInstant().epochMilliseconds + deltaMs,
    ),
    value.timeZoneId,
  );
}

/** `true` when `a` happens strictly before `b` (legacy `LegacyTime#lessThan`). */
export function zonedLessThan(
  a: ZonedDateTime | Instant,
  b: ZonedDateTime | Instant,
): boolean {
  return zonedSecondsDiff(a, b,) < 0;
}

/** `true` when `a` happens strictly after `b` (legacy `LegacyTime#greaterThan`). */
export function zonedGreaterThan(
  a: ZonedDateTime | Instant,
  b: ZonedDateTime | Instant,
): boolean {
  return zonedSecondsDiff(a, b,) > 0;
}

/**
 * How many whole or fractional `unit` steps elapse from `start` to `end`.
 * Hours, days and weeks count absolute elapsed time; months, quarters and
 * years count calendar steps, like the legacy `LegacyTime#*To` family that the
 * Gantt scale geometry relies on.
 */
export function zonedStepsTo(
  start: ZonedDateTime,
  end: ZonedDateTime,
  unit: "hour" | "day" | "week" | "month" | "quarter" | "year",
): number {
  switch (unit) {
    case "hour":
      return start.toInstant().until(end.toInstant(),).total({
        unit: "hours",
      },);
    case "day":
      return start.toInstant().until(end.toInstant(),).total({
        unit: "days",
      },);
    case "week":
      return start.toInstant().until(end.toInstant(),).total({
        unit: "days",
      },) / 7;
    case "month":
      return start.until(end, { largestUnit: "years", },).total({
        unit: "months",
        relativeTo: start,
      },);
    case "quarter":
      return start.until(end, { largestUnit: "years", },).total({
        unit: "months",
        relativeTo: start,
      },) / 3;
    case "year":
      return start.until(end, { largestUnit: "years", },).total({
        unit: "years",
        relativeTo: start,
      },);
  }
}

/** Parses a TJP duration and normalizes exact units to seconds or smaller. */
export function parseDuration(value: string,): Duration {
  try {
    const match = value.match(/^(\d+(?:\.\d+)?)(min|s|h|d|w|m|y)$/,);
    if (!match) {
      throw new Error("Invalid TJP duration",);
    }

    const amount = Number(match[1],);
    const unit = match[2]!;
    if (unit === "m" || unit === "y") {
      if (!Number.isInteger(amount,)) {
        throw new Error("Calendar duration units must be whole numbers",);
      }
      return temporal.Duration.from(
        unit === "m" ? { months: amount, } : { years: amount, },
      );
    }

    const factors: Record<string, number> = {
      s: 1,
      min: 60,
      h: 3600,
      d: 86400,
      w: 604800,
    };
    const totalSeconds = amount * factors[unit]!;
    if (!Number.isSafeInteger(totalSeconds,)) {
      throw new Error("Duration must resolve to whole seconds",);
    }

    const days = Math.floor(totalSeconds / 86400,);
    const hours = Math.floor((totalSeconds % 86400) / 3600,);
    const minutes = Math.floor((totalSeconds % 3600) / 60,);
    const seconds = totalSeconds % 60;
    return temporal.Duration.from({ days, hours, minutes, seconds, },);
  } catch (error) {
    throw invalidTemporalValue(value, error,);
  }
}

/** Totals a duration, requiring calendar context for months and years. */
export function durationTotal(
  duration: Duration,
  unit: DurationTotalUnit,
  relativeTo?: PlainDate | PlainDateTime | ZonedDateTime,
): number {
  try {
    if ((duration.months !== 0 || duration.years !== 0) && !relativeTo) {
      throw new Error("Month and year totals require relativeTo",);
    }
    return duration.total(relativeTo ? { unit, relativeTo, } : { unit, },);
  } catch (error) {
    throw invalidTemporalValue(duration.toString(), error,);
  }
}

const FORMAT_DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const FORMAT_DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat",];
const FORMAT_MONTH_NAMES = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const FORMAT_MONTH_ABBR = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const FORMAT_VALID_SPECIFIERS = new Set([
  "Y",
  "y",
  "m",
  "d",
  "H",
  "M",
  "S",
  "A",
  "a",
  "B",
  "b",
  "z",
  "Q",
  "Z",
  "p",
  "I",
  "j",
  "W",
  "x",
  "X",
],);

function formatTimeZoneAbbr(date: ZonedDateTime,): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: date.timeZoneId,
    timeZoneName: "short",
  },).formatToParts(date.toInstant().epochMilliseconds,);
  return parts.find((part,) => part.type === "timeZoneName")?.value ??
    date.timeZoneId;
}

/** Formats a zoned value with the supported TJP `strftime` subset. */
export function formatTemporal(date: ZonedDateTime, format: string,): string {
  const weekday = date.dayOfWeek % 7;
  const offset = date.offset.replace(":", "",);
  const timeZoneAbbr = format.includes("%Z",) ? formatTimeZoneAbbr(date,) : "";
  const dayOfYear = date.dayOfYear;
  const daysSinceMonday = date.dayOfWeek === 7 ? 6 : date.dayOfWeek - 1;
  const weekNumber = Math.floor((dayOfYear - 1 + daysSinceMonday) / 7,);
  const values: Record<string, string> = {
    "%Y": String(date.year,).padStart(4, "0",),
    "%y": String(date.year % 100,).padStart(2, "0",),
    "%m": String(date.month,).padStart(2, "0",),
    "%d": String(date.day,).padStart(2, "0",),
    "%H": String(date.hour,).padStart(2, "0",),
    "%M": String(date.minute,).padStart(2, "0",),
    "%S": String(date.second,).padStart(2, "0",),
    "%A": FORMAT_DAY_NAMES[weekday] ?? "Unknown",
    "%a": FORMAT_DAY_ABBR[weekday] ?? "Unknown",
    "%B": FORMAT_MONTH_NAMES[date.month] ?? "Unknown",
    "%b": FORMAT_MONTH_ABBR[date.month] ?? "Unknown",
    "%z": offset,
    "%Q": String(Math.floor((date.month - 1) / 3,) + 1,),
    "%Z": timeZoneAbbr,
    "%p": date.hour < 12 ? "AM" : "PM",
    "%I": String(date.hour % 12 || 12,).padStart(2, "0",),
    "%j": String(dayOfYear,).padStart(3, "0",),
    "%W": String(weekNumber,).padStart(2, "0",),
    "%x": `${String(date.month,).padStart(2, "0",)}/${
      String(date.day,).padStart(2, "0",)
    }/${String(date.year % 100,).padStart(2, "0",)}`,
    "%X": `${String(date.hour,).padStart(2, "0",)}:${
      String(date.minute,).padStart(2, "0",)
    }:${String(date.second,).padStart(2, "0",)}`,
  };

  return format.replace(/%%|%[A-Za-z]/g, (token,) => {
    if (token === "%%") return "%";
    if (!FORMAT_VALID_SPECIFIERS.has(token.slice(1,),)) {
      throw new TjArgumentError(`Invalid format specifier: ${token}`,);
    }
    return values[token] ?? token;
  },);
}

/**
 * Canonical `LegacyTime#to_s` equivalent: with an explicit format it delegates to
 * {@link formatTemporal}; with `null`/missing format it falls back to the same
 * default string the legacy class produced (including the replicated Ruby bug
 * when `compat.keepRubyBugs` is on: `%Y-%m-%d-%H:%M[:%S]-%z`, else
 * `%Y-%m-%d %H:%M:%S %z`). Report code interpolates calendar values through
 * this helper to stay byte-identical with the frozen Ruby oracle.
 *
 * Fase 25.8 RULING: the `keepRubyBugs` branch is retained on purpose. The
 * default form is TaskJuggler's native `.tjp` date syntax, used as the wire
 * format for the status/time-sheet export (the receiver parses it back), so
 * this is a serialization contract, not a legacy arithmetic quirk. Only the
 * branches guarding the retired `TjTime` methods were dropped with the class.
 */
export function zonedToStr(
  value: ZonedDateTime,
  format?: string | null,
): string {
  if (format !== undefined && format !== null) {
    return formatTemporal(value, format,);
  }
  if (compat.keepRubyBugs) {
    const sec = Math.floor(value.toInstant().epochMilliseconds / 1000,) % 60;
    return formatTemporal(
      value,
      `%Y-%m-%d-%H:%M${sec === 0 ? "" : ":%S"}-%z`,
    );
  }
  return formatTemporal(value, "%Y-%m-%d %H:%M:%S %z",);
}
