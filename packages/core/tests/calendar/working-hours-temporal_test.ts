import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { WorkingHours, } from "../../src/calendar/working-hours.ts";
import { TjArgumentError, } from "../../src/model/errors.ts";
import {
  type Instant,
  type PlainTime,
  temporal,
} from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import {
  instantToZonedDateTime,
  parseTjDate,
} from "../../src/time/temporal.ts";

function instant(value: string,): Instant {
  return temporal.Instant.from(value,);
}

function plainTime(value: string,): PlainTime {
  return temporal.PlainTime.from(value,);
}

function assertRange(
  actual: [PlainTime, PlainTime,],
  start: string,
  end: string,
): void {
  assertEquals(actual[0] instanceof temporal.PlainTime, true,);
  assertEquals(actual[1] instanceof temporal.PlainTime, true,);
  assertEquals(temporal.PlainTime.compare(actual[0], plainTime(start,),), 0,);
  assertEquals(temporal.PlainTime.compare(actual[1], plainTime(end,),), 0,);
}

const MONDAY = instant("2026-01-05T00:00:00Z",);
const WEDNESDAY = instant("2026-01-07T00:00:00Z",);

describe("WorkingHours Temporal contract", () => {
  describe("constructor", () => {
    it("stores exact Instant bounds", () => {
      const start = instant("2026-01-05T00:00:00.000000001Z",);
      const end = instant("2026-01-07T00:00:00.000000001Z",);
      const wh = new WorkingHours(3600, start, end, "UTC",);

      assertEquals(wh.startDate instanceof temporal.Instant, true,);
      assertEquals(wh.endDate instanceof temporal.Instant, true,);
      assertEquals(wh.startDate.epochNanoseconds, start.epochNanoseconds,);
      assertEquals(wh.endDate.epochNanoseconds, end.epochNanoseconds,);
      assertEquals(wh.slotDuration, 3600,);
      assertEquals(wh.timezone, "UTC",);
      assertEquals(wh.scoreboard, null,);
    });

    it("rejects Date and ZonedDateTime bounds", () => {
      assertThrows(
        () =>
          new WorkingHours(
            3600,
            new Date(MONDAY.toString(),) as unknown as Instant,
            WEDNESDAY,
          ),
        TjArgumentError,
        "startDate must be an Instant",
      );
      assertThrows(
        () =>
          new WorkingHours(
            3600,
            MONDAY,
            instantToZonedDateTime(WEDNESDAY, "UTC",) as unknown as Instant,
          ),
        TjArgumentError,
        "endDate must be an Instant",
      );
    });

    it("defaults Monday through Friday to PlainTime 09:00-17:00", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      for (let day = 1; day <= 5; day++) {
        assertEquals(wh.days[day]!.length, 1,);
        assertRange(wh.days[day]![0]!, "09:00", "17:00",);
      }
      assertEquals(wh.days[0], [],);
      assertEquals(wh.days[6], [],);
      assertEquals(wh.timezone, null,);
    });
  });

  describe("working ranges", () => {
    it("sets and reads multiple PlainTime intervals", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      wh.setWorkingHours(0, [
        [plainTime("08:15:30",), plainTime("12:00",),],
        [plainTime("12:45",), plainTime("16:30",),],
      ],);

      const sunday = wh.getWorkingHours(0,);
      assertEquals(sunday.length, 2,);
      assertRange(sunday[0]!, "08:15:30", "12:00",);
      assertRange(sunday[1]!, "12:45", "16:30",);
    });

    it("rejects numeric and ZonedDateTime interval values", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      const numeric = [[9 * 3600, 17 * 3600,],] as unknown as Array<
        [PlainTime, PlainTime,]
      >;
      const legacy = [[
        parseTjDate("2026-01-05-09:00", "UTC",),
        parseTjDate("2026-01-05-17:00", "UTC",),
      ],] as unknown as Array<[PlainTime, PlainTime,]>;

      assertThrows(() => wh.setWorkingHours(1, numeric,), TjArgumentError,);
      assertThrows(() => wh.setWorkingHours(1, legacy,), TjArgumentError,);
    });

    it("rejects out-of-range weekdays", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      assertThrows(
        () => wh.setWorkingHours(-1, [],),
        TjArgumentError,
        "dayOfWeek out of range: -1",
      );
      assertThrows(
        () => wh.setWorkingHours(7, [],),
        TjArgumentError,
        "dayOfWeek out of range: 7",
      );
    });

    it("rejects empty and inverted PlainTime ranges", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      for (const [start, end,] of [["09:00", "09:00",], ["17:00", "09:00",],]) {
        assertThrows(
          () =>
            wh.setWorkingHours(1, [[plainTime(start!,), plainTime(end!,),],],),
          TjArgumentError,
          "Interval end time must be larger than start time",
        );
      }
    });

    it("invalidates the materialized scoreboard when ranges change", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      wh.onShift(MONDAY,);
      assertEquals(wh.scoreboard !== null, true,);

      wh.setWorkingHours(1, [[plainTime("10:00",), plainTime("18:00",),],],);

      assertEquals(wh.scoreboard, null,);
    });
  });

  describe("onShift", () => {
    it("uses exact Instant nanoseconds at half-open local boundaries", () => {
      const start = instant("2026-01-05T08:30:00.123456789Z",);
      const end = instant("2026-01-05T18:00:00.123456789Z",);
      const wh = new WorkingHours(1800, start, end, "UTC",);

      assertEquals(
        wh.onShift(instant("2026-01-05T09:00:00.123456788Z",),),
        false,
      );
      assertEquals(
        wh.onShift(instant("2026-01-05T09:00:00.123456789Z",),),
        true,
      );
      assertEquals(
        wh.onShift(instant("2026-01-05T17:00:00.123456788Z",),),
        true,
      );
      assertEquals(
        wh.onShift(instant("2026-01-05T17:00:00.123456789Z",),),
        false,
      );
    });

    it("continues to accept scoreboard slot indices", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      assertEquals(wh.onShift(9,), true,);
      assertEquals(wh.onShift(17,), false,);
    });

    it("rejects Date and ZonedDateTime shift queries", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      assertThrows(
        () => wh.onShift(new Date(MONDAY.toString(),) as unknown as Instant,),
        TjArgumentError,
      );
      assertThrows(
        () =>
          wh.onShift(
            instantToZonedDateTime(MONDAY, "UTC",) as unknown as Instant,
          ),
        TjArgumentError,
      );
    });

    it("uses the configured timezone for onShift boundaries", () => {
      const wh = new WorkingHours(
        3600,
        MONDAY,
        WEDNESDAY,
        "America/New_York",
      );

      assertEquals(wh.onShift(instant("2026-01-05T13:59:59Z",),), false,);
      assertEquals(wh.onShift(instant("2026-01-05T14:00:00Z",),), true,);
    });

    it("rejects an invalid configured timezone", () => {
      const wh = new WorkingHours(
        3600,
        MONDAY,
        WEDNESDAY,
        "Invalid/Zone",
      );

      assertThrows(
        () => wh.onShift(MONDAY,),
        TjArgumentError,
        "Illegal time zone Invalid/Zone",
      );
    });
  });

  describe("DST", () => {
    it("keeps 09:00-17:00 local after the spring-forward transition", () => {
      const wh = new WorkingHours(
        3600,
        instant("2026-03-09T00:00:00Z",),
        instant("2026-03-10T00:00:00Z",),
        "America/New_York",
      );

      // 09:00 EDT is 13:00Z; 08:59:59 EDT is 12:59:59Z.
      assertEquals(wh.onShift(instant("2026-03-09T12:59:59Z",),), false,);
      assertEquals(wh.onShift(instant("2026-03-09T13:00:00Z",),), true,);
      assertEquals(wh.onShift(instant("2026-03-09T21:00:00Z",),), false,);
    });

    it("keeps 09:00-17:00 local after the fall-back transition", () => {
      const wh = new WorkingHours(
        3600,
        instant("2026-11-02T00:00:00Z",),
        instant("2026-11-03T00:00:00Z",),
        "America/New_York",
      );

      // 09:00 EST is 14:00Z; 08:59:59 EST is 13:59:59Z.
      assertEquals(wh.onShift(instant("2026-11-02T13:59:59Z",),), false,);
      assertEquals(wh.onShift(instant("2026-11-02T14:00:00Z",),), true,);
      assertEquals(wh.onShift(instant("2026-11-02T22:00:00Z",),), false,);
    });
  });

  describe("timeOff", () => {
    it("honors half-open shift boundaries", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      assertEquals(
        wh.timeOff(
          new TimeInterval(
            instant("2026-01-05T08:00:00Z",),
            instant("2026-01-05T09:00:00Z",),
          ),
        ),
        true,
      );
      assertEquals(
        wh.timeOff(
          new TimeInterval(
            instant("2026-01-05T09:00:00Z",),
            instant("2026-01-05T10:00:00Z",),
          ),
        ),
        false,
      );
      assertEquals(
        wh.timeOff(
          new TimeInterval(
            instant("2026-01-05T17:00:00Z",),
            instant("2026-01-05T18:00:00Z",),
          ),
        ),
        true,
      );
    });

    it("returns true for empty and wholly off-shift intervals", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      wh.setWorkingHours(2, [],);

      assertEquals(
        wh.timeOff(new TimeInterval(MONDAY, MONDAY,),),
        true,
      );
      assertEquals(
        wh.timeOff(
          new TimeInterval(
            instant("2026-01-06T00:00:00Z",),
            instant("2026-01-06T12:00:00Z",),
          ),
        ),
        true,
      );
    });
  });

  describe("weeklyWorkingHours", () => {
    it("returns 40 for the default week", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);

      assertEquals(wh.weeklyWorkingHours(), 40,);
    });

    it("totals fractional PlainTime ranges as numeric hours", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      for (let day = 0; day < 7; day++) wh.setWorkingHours(day, [],);
      wh.setWorkingHours(1, [[plainTime("09:00",), plainTime("12:30",),],],);

      assertEquals(wh.weeklyWorkingHours(), 3.5,);
    });

    it("treats the final PlainTime nanosecond as the end of a full day", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      for (let day = 0; day < 7; day++) wh.setWorkingHours(day, [],);
      wh.setWorkingHours(1, [[
        plainTime("00:00",),
        plainTime("23:59:59.999999999",),
      ],],);

      assertRange(
        wh.getWorkingHours(1,)[0]!,
        "00:00",
        "23:59:59.999999999",
      );
      assertEquals(wh.weeklyWorkingHours(), 24,);
    });
  });

  describe("copy-on-write", () => {
    it("deep-copies weekday arrays and range tuples", () => {
      const original = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      const copy = new WorkingHours(original,);

      assertEquals(copy.days[1] === original.days[1], false,);
      assertEquals(copy.days[1]![0] === original.days[1]![0], false,);
      original.setWorkingHours(1, [[
        plainTime("10:00",),
        plainTime("18:00",),
      ],],);
      assertRange(copy.days[1]![0]!, "09:00", "17:00",);
    });

    it("shares the scoreboard until either copy changes", () => {
      const original = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      const copy = new WorkingHours(original,);

      assertEquals(copy.scoreboard === original.scoreboard, true,);
      assertEquals(copy.scoreboard !== null, true,);

      copy.setWorkingHours(1, [[plainTime("10:00",), plainTime("18:00",),],],);

      assertEquals(copy.scoreboard, null,);
      assertEquals(original.scoreboard !== null, true,);
    });
  });

  describe("equals", () => {
    it("compares Instant and PlainTime values rather than object identity", () => {
      const first = new WorkingHours(3600, MONDAY, WEDNESDAY, "UTC",);
      const second = new WorkingHours(
        3600,
        instant(MONDAY.toString(),),
        instant(WEDNESDAY.toString(),),
        "UTC",
      );

      assertEquals(first.equals(second,), true,);
    });

    it("detects nanosecond, timezone, slot, and range differences", () => {
      const first = new WorkingHours(3600, MONDAY, WEDNESDAY, "UTC",);
      const laterStart = new WorkingHours(
        3600,
        instant("2026-01-05T00:00:00.000000001Z",),
        WEDNESDAY,
        "UTC",
      );
      const laterEnd = new WorkingHours(
        3600,
        MONDAY,
        instant("2026-01-07T00:00:00.000000001Z",),
        "UTC",
      );
      const otherZone = new WorkingHours(
        3600,
        MONDAY,
        WEDNESDAY,
        "Asia/Tokyo",
      );
      const otherSlot = new WorkingHours(1800, MONDAY, WEDNESDAY, "UTC",);
      const otherRange = new WorkingHours(3600, MONDAY, WEDNESDAY, "UTC",);
      otherRange.setWorkingHours(1, [[
        plainTime("10:00",),
        plainTime("18:00",),
      ],],);

      assertEquals(first.equals(laterStart,), false,);
      assertEquals(first.equals(laterEnd,), false,);
      assertEquals(first.equals(otherZone,), false,);
      assertEquals(first.equals(otherSlot,), false,);
      assertEquals(first.equals(otherRange,), false,);
      assertEquals(first.equals(null as unknown as WorkingHours,), false,);
    });
  });

  describe("to_s", () => {
    it("preserves the legacy debug format", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      const expected =
        "Sun: off\nMon: 9:0 - 17:0\nTue: 9:0 - 17:0\nWed: 9:0 - 17:0\nThu: 9:0 - 17:0\nFri: 9:0 - 17:0\nSat: off";

      assertEquals(wh.to_s(), expected,);
    });

    it("renders an end-of-day PlainTime range as 24:00", () => {
      const wh = new WorkingHours(3600, MONDAY, WEDNESDAY,);
      for (let day = 0; day < 7; day++) wh.setWorkingHours(day, [],);
      wh.setWorkingHours(1, [[
        plainTime("00:00",),
        plainTime("23:59:59.999999999",),
      ],],);

      assertEquals(
        wh.to_s(),
        "Sun: off\nMon: 0:0 - 24:00\nTue: off\nWed: off\nThu: off\nFri: off\nSat: off",
      );
    });
  });
});
