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

const START = instant("2026-01-01T00:00:00Z",);
const END = instant("2026-01-07T00:00:00Z",);

describe("WorkingHours", () => {
  describe("constructor", () => {
    it("creates with 4 args", () => {
      const wh = new WorkingHours(300, START, END, "UTC",);
      assertEquals(wh.slotDuration, 300,);
      assertEquals(wh.startDate.epochNanoseconds, START.epochNanoseconds,);
      assertEquals(wh.endDate.epochNanoseconds, END.epochNanoseconds,);
      assertEquals(wh.timezone, "UTC",);
    });

    it("creates copy from WorkingHours", () => {
      const original = new WorkingHours(300, START, END,);
      const copy = new WorkingHours(original,);
      assertEquals(copy.slotDuration, 300,);
      assertEquals(copy.startDate.epochNanoseconds, START.epochNanoseconds,);
      assertEquals(copy.endDate.epochNanoseconds, END.epochNanoseconds,);
      assertEquals(copy.timezone, null,);
    });

    it("throws when missing required args", () => {
      assertThrows(
        () =>
          new WorkingHours(
            undefined as unknown as number,
            undefined as unknown as Instant,
            undefined as unknown as Instant,
          ),
        Error,
        "You must supply values for slotDuration, start and end dates",
      );
    });

    it("sets default working hours Mon-Fri 9-17", () => {
      const wh = new WorkingHours(300, START, END,);
      for (let day = 1; day <= 5; day++) {
        assertEquals(wh.days[day]!.length, 1,);
        assertRange(wh.days[day]![0]!, "09:00", "17:00",);
      }
    });
  });

  describe("@days structure", () => {
    it("has 7 entries", () => {
      const wh = new WorkingHours(300, START, END,);
      assertEquals(wh.days.length, 7,);
    });

    it("Sunday and Saturday are empty", () => {
      const wh = new WorkingHours(300, START, END,);
      assertEquals(wh.days[0]!.length, 0,);
      assertEquals(wh.days[6]!.length, 0,);
    });
  });

  describe("copy constructor deep copy", () => {
    it("days intervals are independent copies", () => {
      const original = new WorkingHours(300, START, END,);
      const copy = new WorkingHours(original,);
      original.setWorkingHours(1, [[
        plainTime("10:00",),
        plainTime("18:00",),
      ],],);
      assertRange(copy.days[1]![0]!, "09:00", "17:00",);
    });

    it("scoreboard is shared (copy-on-write)", () => {
      const original = new WorkingHours(300, START, END,);
      const copy = new WorkingHours(original,);
      original.onShift(START,);
      assertEquals(copy.scoreboard === original.scoreboard, true,);
    });

    it("setting working hours on copy breaks share", () => {
      const original = new WorkingHours(300, START, END,);
      const copy = new WorkingHours(original,);
      original.onShift(START,);
      copy.setWorkingHours(1, [[
        plainTime("10:00",),
        plainTime("18:00",),
      ],],);
      assertEquals(copy.scoreboard, null,);
      assertEquals(original.scoreboard !== null, true,);
    });
  });

  describe("setWorkingHours", () => {
    it("sets intervals for valid dayOfWeek", () => {
      const wh = new WorkingHours(300, START, END,);
      wh.setWorkingHours(0, [[
        plainTime("08:00",),
        plainTime("16:00",),
      ],],);
      assertEquals(wh.days[0]!.length, 1,);
      assertRange(wh.days[0]![0]!, "08:00", "16:00",);
    });

    it("throws for dayOfWeek < 0", () => {
      const wh = new WorkingHours(300, START, END,);
      assertThrows(
        () => wh.setWorkingHours(-1, [],),
        TjArgumentError,
        "dayOfWeek out of range: -1",
      );
    });

    it("throws for dayOfWeek > 6", () => {
      const wh = new WorkingHours(300, START, END,);
      assertThrows(
        () => wh.setWorkingHours(7, [],),
        TjArgumentError,
        "dayOfWeek out of range: 7",
      );
    });

    it("throws when interval end <= start", () => {
      const wh = new WorkingHours(300, START, END,);
      assertThrows(
        () =>
          wh.setWorkingHours(1, [[
            plainTime("17:00",),
            plainTime("09:00",),
          ],],),
        TjArgumentError,
        "Interval end time must be larger than start time",
      );
    });

    it("rejects numeric interval values", () => {
      const wh = new WorkingHours(300, START, END,);
      assertThrows(
        () =>
          wh.setWorkingHours(
            1,
            [[9 * 60 * 60, 17 * 60 * 60,],] as unknown as Array<
              [PlainTime, PlainTime,]
            >,
          ),
        TjArgumentError,
        "Time interval values must be PlainTime instances",
      );
    });

    it("resets scoreboard when called", () => {
      const wh = new WorkingHours(300, START, END,);
      wh.onShift(START,);
      assertEquals(wh.scoreboard !== null, true,);
      wh.setWorkingHours(1, [[
        plainTime("10:00",),
        plainTime("18:00",),
      ],],);
      assertEquals(wh.scoreboard, null,);
    });
  });

  describe("getWorkingHours", () => {
    it("returns intervals for a day", () => {
      const wh = new WorkingHours(300, START, END,);
      const hours = wh.getWorkingHours(1,);
      assertEquals(hours.length, 1,);
      assertRange(hours[0]!, "09:00", "17:00",);
    });
  });

  describe("onShift?", () => {
    it("returns true for working slot", () => {
      const start = instant("2026-01-05T09:00:00Z",);
      const end = instant("2026-01-07T00:00:00Z",);
      const wh = new WorkingHours(300, start, end,);
      assertEquals(wh.onShift(start,), true,);
    });

    it("returns false for non-working slot", () => {
      const start = instant("2026-01-05T00:00:00Z",);
      const end = instant("2026-01-07T00:00:00Z",);
      const wh = new WorkingHours(300, start, end,);
      assertEquals(wh.onShift(instant("2026-01-07T09:00:00Z",),), false,);
    });

    it("accepts number index", () => {
      const start = instant("2026-01-05T00:00:00Z",);
      const end = instant("2026-01-07T00:00:00Z",);
      const wh = new WorkingHours(300, start, end,);
      assertEquals(wh.onShift(0,), false,);
    });

    it("lazy initScoreboard", () => {
      const start = instant("2026-01-05T00:00:00Z",);
      const end = instant("2026-01-07T00:00:00Z",);
      const wh = new WorkingHours(300, start, end,);
      assertEquals(wh.scoreboard, null,);
      wh.onShift(start,);
      assertEquals(wh.scoreboard !== null, true,);
    });

    it("uses its configured timezone for scoreboard initialization", () => {
      const start = instant("2026-01-05T00:00:00Z",);
      const end = instant("2026-01-05T02:00:00Z",);
      const wh = new WorkingHours(3600, start, end, "America/New_York",);
      wh.setWorkingHours(0, [[
        plainTime("19:00",),
        plainTime("20:00",),
      ],],);
      wh.setWorkingHours(1, [],);

      // `2026-01-05T00:00Z` é domingo 19:00 em America/New_York, dentro da
      // janela configurada — prova que o fuso vem da configuração, não do host.
      assertEquals(wh.onShift(start,), true,);
    });

    it("rejects an invalid configured timezone", () => {
      const start = instant("2026-01-05T00:00:00Z",);
      const end = instant("2026-01-05T02:00:00Z",);
      const wh = new WorkingHours(3600, start, end, "Invalid/Zone",);

      assertThrows(
        () => wh.onShift(start,),
        TjArgumentError,
        "Illegal time zone Invalid/Zone",
      );
    });
  });

  describe("timeOff?", () => {
    it("returns true when all slots are off", () => {
      const wh = new WorkingHours(300, START, END,);
      const interval = new TimeInterval(
        instant("2026-01-07T00:00:00Z",),
        instant("2026-01-07T12:00:00Z",),
      );
      assertEquals(wh.timeOff(interval,), true,);
    });

    it("returns false when any slot is on", () => {
      const wh = new WorkingHours(300, START, END,);
      const interval = new TimeInterval(
        instant("2026-01-05T08:00:00Z",),
        instant("2026-01-05T10:00:00Z",),
      );
      assertEquals(wh.timeOff(interval,), false,);
    });

    it("returns true for empty interval", () => {
      const wh = new WorkingHours(300, START, END,);
      const interval = new TimeInterval(START, START,);
      assertEquals(wh.timeOff(interval,), true,);
    });
  });

  describe("weeklyWorkingHours", () => {
    it("returns 40 for default Mon-Fri 9-17", () => {
      const wh = new WorkingHours(300, START, END,);
      assertEquals(wh.weeklyWorkingHours(), 40,);
    });

    it("returns 0 for all days off", () => {
      const wh = new WorkingHours(300, START, END,);
      for (let day = 0; day < 7; day++) {
        wh.setWorkingHours(day, [],);
      }
      assertEquals(wh.weeklyWorkingHours(), 0,);
    });

    it("sums multiple intervals per day", () => {
      const wh = new WorkingHours(300, START, END,);
      wh.setWorkingHours(1, [
        [plainTime("09:00",), plainTime("12:00",),],
        [plainTime("13:00",), plainTime("17:00",),],
      ],);
      assertEquals(wh.weeklyWorkingHours(), 39,);
    });

    it("reflects setWorkingHours changes after a cached read", () => {
      // Guards the weeklyWorkingHours() memoization: a first read populates the
      // cache; a subsequent mutation must invalidate it so the next read is
      // recomputed, not stale.
      const wh = new WorkingHours(300, START, END,);
      assertEquals(wh.weeklyWorkingHours(), 40,); // prime the cache
      wh.setWorkingHours(1, [],); // drop Monday's 8h
      assertEquals(wh.weeklyWorkingHours(), 32,);
      wh.setWorkingHours(
        6,
        [[plainTime("10:00",), plainTime("11:00",),],],
      ); // add 1h on Sunday
      assertEquals(wh.weeklyWorkingHours(), 33,);
    });
  });

  describe("to_s", () => {
    it("returns string representation", () => {
      const wh = new WorkingHours(300, START, END,);
      const expected =
        "Sun: off\nMon: 9:0 - 17:0\nTue: 9:0 - 17:0\nWed: 9:0 - 17:0\nThu: 9:0 - 17:0\nFri: 9:0 - 17:0\nSat: off";
      assertEquals(wh.to_s(), expected,);
    });
  });

  describe("equals", () => {
    it("returns true for identical objects", () => {
      const wh1 = new WorkingHours(300, START, END,);
      const wh2 = new WorkingHours(300, START, END,);
      assertEquals(wh1.equals(wh2,), true,);
    });

    it("returns false for different slotDuration", () => {
      const wh1 = new WorkingHours(300, START, END,);
      const wh2 = new WorkingHours(600, START, END,);
      assertEquals(wh1.equals(wh2,), false,);
    });
  });

  describe("deepClone", () => {
    it("creates independent copy", () => {
      const original = new WorkingHours(300, START, END,);
      const clone = original.deepClone();
      original.setWorkingHours(1, [[
        plainTime("10:00",),
        plainTime("18:00",),
      ],],);
      assertRange(clone.days[1]![0]!, "09:00", "17:00",);
    });
  });

  describe("timezone setter", () => {
    it("sets timezone and invalidates scoreboard", () => {
      const wh = new WorkingHours(300, START, END,);
      wh.onShift(START,);
      assertEquals(wh.scoreboard !== null, true,);
      wh.timezone = "UTC";
      assertEquals(wh.timezone, "UTC",);
      assertEquals(wh.scoreboard, null,);
    });
  });

  describe("onShift? across DST (Europe/Berlin)", () => {
    it("keeps the 9-17 local grid across the spring-forward day", () => {
      // 2026-03-29 (Sunday): Berlin jumps 02:00 → 03:00 local.
      const start = instant("2026-03-27T00:00:00Z",);
      const end = instant("2026-03-31T00:00:00Z",);
      const wh = new WorkingHours(3600, start, end, "Europe/Berlin",);
      // Friday 2026-03-27 09:00 local = 08:00Z (CET, +01:00).
      assertEquals(wh.onShift(instant("2026-03-27T08:00:00Z",),), true,);
      // The transition day is a Sunday: off regardless of the hour.
      assertEquals(wh.onShift(instant("2026-03-29T08:00:00Z",),), false,);
      // Monday 2026-03-30 09:00 local = 07:00Z (CEST, +02:00).
      assertEquals(wh.onShift(instant("2026-03-30T07:00:00Z",),), true,);
      // Monday 08:00 local = 06:00Z is still before the shift.
      assertEquals(wh.onShift(instant("2026-03-30T06:00:00Z",),), false,);
    });

    it("keeps the 9-17 local grid across the fall-back day", () => {
      // 2026-10-25 (Sunday): Berlin repeats 02:00 local (03:00 → 02:00).
      const start = instant("2026-10-23T00:00:00Z",);
      const end = instant("2026-10-27T00:00:00Z",);
      const wh = new WorkingHours(3600, start, end, "Europe/Berlin",);
      // Friday 2026-10-23 09:00 local = 07:00Z (CEST, +02:00).
      assertEquals(wh.onShift(instant("2026-10-23T07:00:00Z",),), true,);
      // Monday 2026-10-26 09:00 local = 08:00Z (CET, +01:00).
      assertEquals(wh.onShift(instant("2026-10-26T08:00:00Z",),), true,);
      // Monday 08:00 local = 07:00Z is still before the shift.
      assertEquals(wh.onShift(instant("2026-10-26T07:00:00Z",),), false,);
    });
  });
});
