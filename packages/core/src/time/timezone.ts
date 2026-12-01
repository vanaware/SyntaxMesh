import { type Instant, temporal, validateTimeZone, } from "./temporal.ts";
import { compat, } from "../compat.ts";

/**
 * Shared `Intl.DateTimeFormat` instances for timezone abbreviations, keyed by
 * profile and zone.
 *
 * Constructing a formatter costs tens of microseconds, and repeated report and
 * formatting requests use the same zones. Instances are immutable and resolve
 * the name per formatted date, so reuse never freezes a DST abbreviation. The
 * map is bounded (FIFO eviction) because zone names come from user input; only
 * successfully constructed formatters are cached.
 */
const formatterCache = new Map<string, Intl.DateTimeFormat>();
const MAX_CACHED_FORMATTERS = 64;

function sharedFormatter(
  kind: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${kind}|${timeZone}`;
  let formatter = formatterCache.get(key,);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { timeZone, ...options, },);
    if (formatterCache.size >= MAX_CACHED_FORMATTERS) {
      const oldest = formatterCache.keys().next().value;
      if (oldest !== undefined) formatterCache.delete(oldest,);
    }
    formatterCache.set(key, formatter,);
  }
  return formatter;
}

/**
 * Tells whether a time zone string is accepted by the runtime.
 *
 * @param zone Time zone string to validate.
 * @returns `true` when the zone is valid.
 */
export function isValidTimeZone(zone: string,): boolean {
  try {
    validateTimeZone(zone,);
    return true;
  } catch {
    return false;
  }
}

/**
 * TJP-facing time-zone validator (canonical replacement for the legacy
 * `LegacyTime.checkTimeZone`). A bare `"UTC"` is always accepted; a name without a
 * region separator is rejected (fixed offsets are not project time zones);
 * anything else is validated against the runtime IANA database. Never touches
 * any process-global state.
 *
 * @param zone Time-zone string to validate.
 * @returns `true` when the zone is accepted by the TJP `timezone`/`validTimeZone`
 * grammar.
 */
export function checkTjTimeZone(zone: string,): boolean {
  if (zone === "UTC") return true;
  if (!zone.includes("/",)) return false;
  return isValidTimeZone(zone,);
}

function toInstant(value: Instant | number,): Instant {
  return typeof value === "number"
    ? temporal.Instant.fromEpochMilliseconds(value * 1000,)
    : value;
}

/**
 * Offset of a time zone for a given instant.
 *
 * @param instant Absolute instant. Epoch seconds remain accepted only by the
 * temporary legacy `LegacyTime` adapter.
 * @param timeZone Time zone string (e.g. `'America/Sao_Paulo'`).
 * @returns The offset in seconds.
 */
export function getOffsetSeconds(
  instant: Instant | number,
  timeZone: string,
): number {
  if (timeZone === "UTC") return 0;
  try {
    const zoned = toInstant(instant,).toZonedDateTimeISO(timeZone,);
    return Number(zoned.offsetNanoseconds,) / 1_000_000_000;
  } catch {
    return 0;
  }
}

/**
 * Formats the UTC offset in the Ruby `strftime %z` form: `+HHMM` / `-HHMM`,
 * without a colon.
 *
 * The colon-free form is required by the `DATE` regex of the TJ scanner
 * (`(-[-+]?\d{4})?`): with a colon, the `to_s` of a `LegacyTime` is not recognized
 * as a `DATE` when it comes back through the parser (date macros).
 *
 * @param instant Absolute instant. Epoch seconds remain accepted only by the
 * temporary legacy `LegacyTime` adapter.
 * @param timeZone Time zone string.
 * @returns The offset as `"+0000"` or `"-0300"`.
 */
export function formatTimezoneOffset(
  instant: Instant | number,
  timeZone: string,
): string {
  const offset = getOffsetSeconds(instant, timeZone,);
  const sign = offset < 0 ? "-" : "+";
  const abs = Math.abs(offset,);
  const hours = String(Math.floor(abs / 3600,),).padStart(2, "0",);
  const mins = String(Math.floor((abs % 3600) / 60,),).padStart(2, "0",);
  return `${sign}${hours}${mins}`;
}

/** Calendar fields of an instant, expressed in a given time zone. */
export interface LocalParts {
  /** Calendar year. */
  year: number;
  /** Month, 1-based. */
  month: number;
  /** Day of the month, 1-based. */
  day: number;
  /** Hour of the day, 0–23. */
  hour: number;
  /** Minute of the hour, 0–59. */
  minute: number;
  /** Second of the minute, 0–59. */
  second: number;
  /** Day of the week, 0 = Sunday. */
  weekday: number;
}

/**
 * Decomposes an instant into the calendar fields of a time zone.
 *
 * @param instant Absolute instant. Epoch seconds remain accepted only by the
 * temporary legacy `LegacyTime` adapter.
 * @param timeZone Time zone string.
 * @returns The local calendar fields, or all zeros when the zone is invalid.
 */
export function getLocalParts(
  instant: Instant | number,
  timeZone: string,
): LocalParts {
  try {
    const local = toInstant(instant,)
      .toZonedDateTimeISO(timeZone,)
      .toPlainDateTime();
    return {
      year: local.year,
      month: local.month,
      day: local.day,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
      weekday: local.dayOfWeek % 7,
    };
  } catch {
    return {
      year: 0,
      month: 0,
      day: 0,
      hour: 0,
      minute: 0,
      second: 0,
      weekday: 0,
    };
  }
}

/**
 * Short time zone abbreviation of an instant (e.g. `"UTC"`, `"EST"`), as
 * rendered for `strftime("%Z")`.
 *
 * @param instant Absolute instant. Epoch seconds remain accepted only by the
 * temporary legacy `LegacyTime` adapter.
 * @param timeZone Time zone string.
 * @returns The abbreviation, or the zone name when ICU yields none.
 * @throws RangeError When the zone is invalid — same contract as the
 * previous inline formatter in `LegacyTime.strftime`.
 */
export function getTimeZoneAbbr(
  instant: Instant | number,
  timeZone: string,
): string {
  if (timeZone === "UTC") return "UTC";
  const value = toInstant(instant,);
  const formatter = sharedFormatter("abbr", timeZone, {
    timeZoneName: "short",
  },);
  const parts = formatter.formatToParts(value.epochMilliseconds,);
  return parts.find((p,) => p.type === "timeZoneName")?.value || timeZone;
}

/**
 * Formats an instant with the legacy default `to_s` shape in deterministic UTC.
 *
 * This compatibility formatter is independent of the temporary global timezone.
 * It preserves the Ruby-compatibility and corrected default formats until report
 * boundaries receive their explicit timezone context.
 *
 * Fase 25.8 RULING: the `keepRubyBugs` branch is the TaskJuggler-native date
 * form consumed by `TimeInterval#to_s` / `ScoreboardInterval#to_s` and the
 * golden report columns; it is a serialization contract, not a retired-method
 * quirk, so it stays after the `TjTime` cutover.
 *
 * @param instant Absolute instant to format.
 * @returns The UTC compatibility representation.
 */
export function formatInstantUtcCompatibility(instant: Instant,): string {
  const local = instant.toZonedDateTimeISO("UTC",).toPlainDateTime();
  const date = `${String(local.year,).padStart(4, "0",)}-${
    String(local.month,).padStart(2, "0",)
  }-${String(local.day,).padStart(2, "0",)}`;
  const hour = String(local.hour,).padStart(2, "0",);
  const minute = String(local.minute,).padStart(2, "0",);
  const second = String(local.second,).padStart(2, "0",);

  if (compat.keepRubyBugs) {
    const seconds = local.second === 0 ? "" : `:${second}`;
    return `${date}-${hour}:${minute}${seconds}-+0000`;
  }
  return `${date} ${hour}:${minute}:${second} +0000`;
}
