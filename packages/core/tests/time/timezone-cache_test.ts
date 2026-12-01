/**
 * Semantic guarantees of the shared timezone formatter cache.
 *
 * Cold and warm entries must produce the same Temporal-derived results while
 * zones and seasons are interleaved and the bounded cache evicts old entries.
 */
import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { temporal, } from "../../src/time/temporal.ts";
import {
  formatTimezoneOffset,
  getLocalParts,
  getOffsetSeconds,
  getTimeZoneAbbr,
  isValidTimeZone,
} from "../../src/time/timezone.ts";

function at(value: string,) {
  return temporal.Instant.from(value,);
}

const CASES = [
  {
    zone: "Europe/Berlin",
    instant: "2026-01-15T12:00:00Z",
    offset: 3600,
    hour: 13,
    formattedOffset: "+0100",
    abbreviation: "GMT+1",
  },
  {
    zone: "America/New_York",
    instant: "2026-01-15T12:00:00Z",
    offset: -18000,
    hour: 7,
    formattedOffset: "-0500",
    abbreviation: "EST",
  },
  {
    zone: "Europe/Berlin",
    instant: "2026-07-15T12:00:00Z",
    offset: 7200,
    hour: 14,
    formattedOffset: "+0200",
    abbreviation: "GMT+2",
  },
  {
    zone: "America/New_York",
    instant: "2026-07-15T12:00:00Z",
    offset: -14400,
    hour: 8,
    formattedOffset: "-0400",
    abbreviation: "EDT",
  },
  {
    zone: "Asia/Kathmandu",
    instant: "2026-01-15T12:00:00Z",
    offset: 20700,
    hour: 17,
    formattedOffset: "+0545",
    abbreviation: "GMT+5:45",
  },
  {
    zone: "Pacific/Marquesas",
    instant: "2026-01-15T12:00:00Z",
    offset: -34200,
    hour: 2,
    formattedOffset: "-0930",
    abbreviation: "GMT-9:30",
  },
] as const;

describe("timezone formatter cache semantics", () => {
  it("keeps results stable while zones and seasons are interleaved", () => {
    for (let pass = 0; pass < 3; pass++) {
      for (const testCase of CASES) {
        const instant = at(testCase.instant,);
        assertEquals(
          getOffsetSeconds(instant, testCase.zone,),
          testCase.offset,
          `${testCase.zone} offset (pass ${pass})`,
        );
        assertEquals(
          getLocalParts(instant, testCase.zone,).hour,
          testCase.hour,
          `${testCase.zone} hour (pass ${pass})`,
        );
      }
    }
  });

  it("keeps local parts correct across a DST transition", () => {
    const before = getLocalParts(
      at("2026-03-29T00:59:59Z",),
      "Europe/Berlin",
    );
    assertEquals(before.hour, 1,);
    assertEquals(before.minute, 59,);
    assertEquals(before.second, 59,);

    const after = getLocalParts(
      at("2026-03-29T01:00:00Z",),
      "Europe/Berlin",
    );
    assertEquals(after.hour, 3,);
    assertEquals(after.minute, 0,);
    assertEquals(after.second, 0,);
    assertEquals(after.day, 29,);
  });

  it("does not mix offset formats or abbreviations between zones", () => {
    for (let pass = 0; pass < 3; pass++) {
      for (const testCase of CASES) {
        const instant = at(testCase.instant,);
        assertEquals(
          formatTimezoneOffset(instant, testCase.zone,),
          testCase.formattedOffset,
          `${testCase.zone} formatted offset (pass ${pass})`,
        );
        assertEquals(
          getTimeZoneAbbr(instant, testCase.zone,),
          testCase.abbreviation,
          `${testCase.zone} abbreviation (pass ${pass})`,
        );
      }
    }
  });

  it("preserves invalid-zone fallbacks on repeated calls", () => {
    for (let i = 0; i < 3; i++) {
      assertEquals(isValidTimeZone("Not/AZone",), false,);
      assertEquals(isValidTimeZone("",), false,);
      assertEquals(isValidTimeZone("+01:00",), false,);
      assertEquals(
        getOffsetSeconds(at("2026-01-15T12:00:00Z",), "Not/AZone",),
        0,
      );
      assertEquals(getLocalParts(at("2026-01-15T12:00:00Z",), "Not/AZone",), {
        year: 0,
        month: 0,
        day: 0,
        hour: 0,
        minute: 0,
        second: 0,
        weekday: 0,
      },);
    }
    assertEquals(isValidTimeZone("UTC",), true,);
    assertEquals(isValidTimeZone("Europe/Berlin",), true,);
  });

  it("keeps results correct after eviction across many zones", () => {
    const zones = Intl.supportedValuesOf("timeZone",);
    const winter = at("2026-01-15T12:00:00Z",);
    const summer = at("2026-07-15T12:00:00Z",);

    for (const zone of zones) {
      getLocalParts(winter, zone,);
      getOffsetSeconds(summer, zone,);
      getTimeZoneAbbr(winter, zone,);
    }

    assertEquals(getOffsetSeconds(winter, "Europe/Berlin",), 3600,);
    assertEquals(getOffsetSeconds(summer, "Europe/Berlin",), 7200,);
    assertEquals(getLocalParts(at("2026-06-01T00:00:00Z",), "UTC",).hour, 0,);
    for (const testCase of CASES) {
      const instant = at(testCase.instant,);
      assertEquals(
        getOffsetSeconds(instant, testCase.zone,),
        testCase.offset,
      );
      assertEquals(
        getTimeZoneAbbr(instant, testCase.zone,),
        testCase.abbreviation,
      );
    }
  });

  it("throws for an invalid abbreviation zone", () => {
    assertThrows(() =>
      getTimeZoneAbbr(at("2026-01-15T12:00:00Z",), "Not/AZone",)
    );
  });
});
