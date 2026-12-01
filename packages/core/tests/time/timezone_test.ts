/**
 * Temporal contract for timezone local parts, offsets, and formatting.
 *
 * Every instant is explicit; none of these tests constructs a host-local Date
 * or depends on the machine's timezone.
 */
import { describe, it, } from "@std/testing/bdd";
import { assertEquals, } from "@std/assert";
import { type Instant, temporal, } from "../../src/time/temporal.ts";
import {
  formatTimezoneOffset,
  getLocalParts,
  getOffsetSeconds,
  getTimeZoneAbbr,
} from "../../src/time/timezone.ts";

function at(value: string,): Instant {
  return temporal.Instant.from(value,);
}

describe("Temporal local parts", () => {
  it("uses hour 0 for midnight", () => {
    const parts = getLocalParts(at("2024-06-01T00:00:00Z",), "UTC",);

    assertEquals(parts, {
      year: 2024,
      month: 6,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0,
      weekday: 6,
    },);
  });

  it("keeps every hour in the 0..23 range across zones", () => {
    const start = at("2024-06-01T00:00:00Z",);
    const zones = ["UTC", "America/New_York", "Europe/Berlin", "Asia/Tokyo",];

    for (const zone of zones) {
      for (let hour = 0; hour < 24; hour++) {
        const parts = getLocalParts(start.add({ hours: hour, },), zone,);
        assertEquals(
          parts.hour >= 0 && parts.hour <= 23,
          true,
          `${zone} ${hour}h -> ${parts.hour}`,
        );
      }
    }
  });

  it("respects the offset and calendar day of the explicit zone", () => {
    const parts = getLocalParts(
      at("2024-06-01T00:00:00Z",),
      "America/New_York",
    );

    assertEquals(parts.year, 2024,);
    assertEquals(parts.month, 5,);
    assertEquals(parts.day, 31,);
    assertEquals(parts.hour, 20,);
    assertEquals(parts.minute, 0,);
    assertEquals(parts.second, 0,);
    assertEquals(parts.weekday, 5,);
  });

  it("handles instants before the epoch and leap days", () => {
    assertEquals(
      getLocalParts(at("1969-12-31T23:59:59Z",), "UTC",),
      {
        year: 1969,
        month: 12,
        day: 31,
        hour: 23,
        minute: 59,
        second: 59,
        weekday: 3,
      },
    );
    const leapDay = getLocalParts(
      at("2024-02-29T12:34:56Z",),
      "UTC",
    );
    assertEquals(leapDay.year, 2024,);
    assertEquals(leapDay.month, 2,);
    assertEquals(leapDay.day, 29,);
    assertEquals(leapDay.hour, 12,);
    assertEquals(leapDay.minute, 34,);
    assertEquals(leapDay.second, 56,);
    assertEquals(leapDay.weekday, 4,);
  });

  it("returns zeroed fields for an invalid zone", () => {
    assertEquals(getLocalParts(at("2024-06-01T00:00:00Z",), "Not/AZone",), {
      year: 0,
      month: 0,
      day: 0,
      hour: 0,
      minute: 0,
      second: 0,
      weekday: 0,
    },);
  });
});

describe("Temporal timezone offsets", () => {
  it("returns zero for UTC", () => {
    assertEquals(getOffsetSeconds(at("1970-01-01T00:00:00Z",), "UTC",), 0,);
    assertEquals(getOffsetSeconds(at("2026-07-15T12:00:00Z",), "UTC",), 0,);
  });

  it("resolves DST offsets for the instant rather than the season cache", () => {
    assertEquals(
      getOffsetSeconds(at("2026-01-15T12:00:00Z",), "Europe/Berlin",),
      3600,
    );
    assertEquals(
      getOffsetSeconds(at("2026-07-15T12:00:00Z",), "Europe/Berlin",),
      7200,
    );
    assertEquals(
      getOffsetSeconds(at("2026-01-15T12:00:00Z",), "America/New_York",),
      -18000,
    );
    assertEquals(
      getOffsetSeconds(at("2026-07-15T12:00:00Z",), "America/New_York",),
      -14400,
    );
  });

  it("preserves half-hour and historical second offsets", () => {
    assertEquals(
      getOffsetSeconds(at("2026-01-15T12:00:00Z",), "Asia/Kathmandu",),
      20700,
    );
    assertEquals(
      getOffsetSeconds(at("2026-01-15T12:00:00Z",), "Pacific/Marquesas",),
      -34200,
    );
    assertEquals(
      getOffsetSeconds(at("1883-11-18T12:00:00Z",), "America/New_York",),
      -17762,
    );
  });

  it("formats offsets without a colon", () => {
    assertEquals(
      formatTimezoneOffset(at("2026-01-15T12:00:00Z",), "Europe/Berlin",),
      "+0100",
    );
    assertEquals(
      formatTimezoneOffset(at("2026-07-15T12:00:00Z",), "Europe/Berlin",),
      "+0200",
    );
    assertEquals(
      formatTimezoneOffset(at("2026-01-15T12:00:00Z",), "Asia/Kathmandu",),
      "+0545",
    );
  });

  it("returns zero for an invalid zone", () => {
    assertEquals(
      getOffsetSeconds(at("2026-01-15T12:00:00Z",), "Not/AZone",),
      0,
    );
  });
});

describe("Temporal timezone abbreviations", () => {
  it("renders UTC and seasonal abbreviations", () => {
    assertEquals(getTimeZoneAbbr(at("2026-01-15T12:00:00Z",), "UTC",), "UTC",);
    assertEquals(
      getTimeZoneAbbr(at("2026-01-15T12:00:00Z",), "Europe/Berlin",),
      "GMT+1",
    );
    assertEquals(
      getTimeZoneAbbr(at("2026-07-15T12:00:00Z",), "Europe/Berlin",),
      "GMT+2",
    );
  });
});
