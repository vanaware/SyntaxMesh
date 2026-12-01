import { compat, } from "../compat.ts";
import {
  formatTemporal,
  type Instant,
  instantToZonedDateTime,
  temporal,
  type ZonedDateTime,
} from "../time/temporal.ts";

/**
 * Formats a query date at the report boundary.
 *
 * Fase 25.8 RULING: the `keepRubyBugs` default branch renders the
 * TaskJuggler-native date form kept for report/oracle parity; it is a
 * display/serialization contract, not a retired `TjTime` method quirk, so it
 * survives the Temporal cutover alongside `zonedToStr`.
 */
export function formatQueryDate(
  date: ZonedDateTime,
  format?: string,
): string {
  const selectedFormat = format ??
    (compat.keepRubyBugs ? "%Y-%m-%d-%H:%M-%z" : "%Y-%m-%d %H:%M:%S %z");
  return formatTemporal(date, selectedFormat,);
}

/** Sortable absolute representation for date-valued query columns. */
export function queryDateSortValue(date: ZonedDateTime,): Instant {
  return date.toInstant();
}

/** Temporary report-boundary adapter for parser-owned legacy dates. */
export function queryDateFromLegacy(
  value: unknown,
  timeZone: string,
): ZonedDateTime | null {
  if (value === null || value === undefined) return null;
  if (value instanceof temporal.ZonedDateTime) {
    return value.timeZoneId === timeZone
      ? value
      : instantToZonedDateTime(value.toInstant(), timeZone,);
  }
  if (value instanceof temporal.Instant) {
    return instantToZonedDateTime(value, timeZone,);
  }
  throw new Error(`Unsupported query date type ${typeof value}`,);
}
