import {
  formatTemporal,
  type Instant,
  instantToZonedDateTime,
  validateTimeZone,
  type ZonedDateTime,
} from "../time/temporal.ts";
import type { JournalQueryLike, } from "./journal.ts";

/** Date input accepted while parser callers still use the legacy facade. */
export type JournalDateInput = ZonedDateTime | { toInstant(): Instant };

/** Query shape accepted by the temporary journal boundary. */
export type JournalQuerySource = JournalQueryLike;

/** Normalizes a journal date to the explicit project timezone. */
export function normalizeJournalDate(
  value: JournalDateInput | null | undefined,
  timeZone: string,
): ZonedDateTime | null {
  if (value == null) return null;
  return instantToZonedDateTime(
    value.toInstant(),
    validateTimeZone(timeZone,),
  );
}

/** Renders a journal date with the explicit report-boundary formatter. */
export function formatJournalDate(
  date: ZonedDateTime,
  format: string = "%Y-%m-%d %H:%M:%S %z",
): string {
  return formatTemporal(date, format,);
}

/** Adapts canonical Query windows for the journal renderer. */
export function legacyJournalQuery(
  query: JournalQuerySource,
): JournalQueryLike {
  return {
    ...query,
    start: query.start,
    end: query.end,
    get rti() {
      return query.rti;
    },
    set rti(value: unknown,) {
      query.rti = value;
    },
  };
}
