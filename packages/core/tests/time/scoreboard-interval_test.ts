import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { TjArgumentError, } from "../../src/model/errors.ts";
import { ScoreboardInterval, } from "../../src/time/scoreboard-interval.ts";
import { type Instant, temporal, } from "../../src/time/temporal.ts";

function instant(value: string,): Instant {
  return temporal.Instant.from(value,);
}

describe("ScoreboardInterval", () => {
  describe("constructor", () => {
    it("copies the exact Instant origin and slot indices", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const original = new ScoreboardInterval(sbStart, 60, 2, 5,);

      const copy = new ScoreboardInterval(original,);

      assertEquals(copy.sbStart instanceof temporal.Instant, true,);
      assertEquals(copy.sbStart.toString(), sbStart.toString(),);
      assertEquals(copy.slotDuration, 60,);
      assertEquals(copy.start, 2,);
      assertEquals(copy.end, 5,);
    });

    it("creates a degenerate interval from one slot index", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2,);

      assertEquals(iv.sbStart.toString(), sbStart.toString(),);
      assertEquals(iv.slotDuration, 60,);
      assertEquals(iv.start, 2,);
      assertEquals(iv.end, 2,);
    });

    it("creates an interval from numeric slot indices", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2, 5,);

      assertEquals(iv.start, 2,);
      assertEquals(iv.end, 5,);
    });

    it("truncates Instant endpoints at exact nanosecond boundaries", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const start = instant("2026-01-01T00:01:59.999999999Z",);
      const end = instant("2026-01-01T00:03:00.123456790Z",);

      const iv = new ScoreboardInterval(sbStart, 60, start, end,);

      assertEquals(iv.start, 1,);
      assertEquals(iv.end, 3,);
    });

    it("creates a degenerate interval from one Instant", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const start = instant("2026-01-01T00:02:00.123456789Z",);

      const iv = new ScoreboardInterval(sbStart, 60, start,);

      assertEquals(iv.start, 2,);
      assertEquals(iv.end, 2,);
    });

    it("rejects Date and ZonedDateTime origins", () => {
      for (
        const sbStart of [
          new Date("2026-01-01T00:00:00Z",),
          instant("2026-01-01T00:00:00Z",).toZonedDateTimeISO("UTC",),
        ]
      ) {
        assertThrows(
          () => new ScoreboardInterval(sbStart, 60, 0,),
          TjArgumentError,
          "sbStart must be an Instant",
        );
      }
    });

    it("rejects Date and ZonedDateTime endpoints", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      for (
        const endpoint of [
          new Date("2026-01-01T00:01:00Z",),
          instant("2026-01-01T00:01:00Z",).toZonedDateTimeISO("UTC",),
        ]
      ) {
        assertThrows(
          () => new ScoreboardInterval(sbStart, 60, endpoint,),
          TjArgumentError,
          "start must be an integer or Instant",
        );
        assertThrows(
          () => new ScoreboardInterval(sbStart, 60, 0, endpoint,),
          TjArgumentError,
          "end must be an integer or Instant",
        );
      }
    });

    it("throws on invalid single argument", () => {
      assertThrows(
        () =>
          new ScoreboardInterval(
            "not a scoreboard interval" as unknown as ScoreboardInterval,
          ),
        TjArgumentError,
        "Illegal argument 1",
      );
    });

    it("throws on invalid slotDuration type", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      assertThrows(
        () => new ScoreboardInterval(sbStart, "not an integer", 2,),
        TjArgumentError,
        "slotDuration must be an integer",
      );
    });

    it("rejects non-integer numeric endpoints", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      assertThrows(
        () => new ScoreboardInterval(sbStart, 60, 1.5,),
        TjArgumentError,
        "start must be an integer or Instant",
      );
      assertThrows(
        () => new ScoreboardInterval(sbStart, 60, 0, 1.5,),
        TjArgumentError,
        "end must be an integer or Instant",
      );
    });

    it("throws on invalid endpoint types", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      assertThrows(
        () => new ScoreboardInterval(sbStart, 60, "not an index",),
        TjArgumentError,
        "start must be an integer or Instant",
      );
      assertThrows(
        () => new ScoreboardInterval(sbStart, 60, 0, "not an index",),
        TjArgumentError,
        "end must be an integer or Instant",
      );
    });

    it("throws on too many arguments", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      assertThrows(
        () => new ScoreboardInterval(sbStart, 60, 2, 5, 10,),
        TjArgumentError,
        "Too many arguments",
      );
    });
  });

  describe("startDate and endDate", () => {
    it("returns exact Instant slot boundaries", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2, 5,);

      assertEquals(iv.startDate() instanceof temporal.Instant, true,);
      assertEquals(iv.endDate() instanceof temporal.Instant, true,);
      assertEquals(
        iv.startDate().toString(),
        "2026-01-01T00:02:00.123456789Z",
      );
      assertEquals(iv.endDate().toString(), "2026-01-01T00:05:00.123456789Z",);
    });
  });

  describe("duration", () => {
    it("returns numeric seconds at the scheduling boundary", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2, 5,);

      assertEquals(iv.duration(), 180,);
    });

    it("returns zero for a degenerate interval", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2,);

      assertEquals(iv.duration(), 0,);
    });
  });

  describe("setters", () => {
    it("sets numeric slot indices", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2, 5,);

      iv.start = 3;
      iv.end = 6;

      assertEquals(iv.start, 3,);
      assertEquals(iv.end, 6,);
    });

    it("converts Instant setters with exact truncation", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 0, 5,);

      iv.start = instant("2026-01-01T00:02:00.122456789Z",);
      iv.end = instant("2026-01-01T00:06:00.123456789Z",);

      assertEquals(iv.start, 1,);
      assertEquals(iv.end, 6,);
    });

    it("rejects Date and ZonedDateTime setters", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 0, 5,);
      for (
        const value of [
          new Date("2026-01-01T00:01:00Z",),
          instant("2026-01-01T00:01:00Z",).toZonedDateTimeISO("UTC",),
        ]
      ) {
        assertThrows(
          () => iv.start = value as unknown as Instant,
          TjArgumentError,
          "start must be an integer or Instant",
        );
        assertThrows(
          () => iv.end = value as unknown as Instant,
          TjArgumentError,
          "end must be an integer or Instant",
        );
      }
    });

    it("rejects non-integer numeric setters", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 0, 5,);

      assertThrows(
        () => iv.start = 1.5,
        TjArgumentError,
        "start must be an integer or Instant",
      );
      assertThrows(
        () => iv.end = 1.5,
        TjArgumentError,
        "end must be an integer or Instant",
      );
    });
  });

  describe("dateToIndex and indexToDate", () => {
    it("uses nanosecond differences to select the containing slot", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 0,);
      const cases: [string, number,][] = [
        ["2026-01-01T00:00:59.123456788Z", 0,],
        ["2026-01-01T00:00:59.123456789Z", 0,],
        ["2026-01-01T00:01:00.123456788Z", 0,],
        ["2026-01-01T00:01:00.123456789Z", 1,],
        ["2026-01-01T00:01:59.999999999Z", 1,],
        ["2026-01-01T00:02:00.123456789Z", 2,],
      ];

      for (const [value, expected,] of cases) {
        assertEquals(iv.dateToIndex(instant(value,),), expected, value,);
      }
    });

    it("rejects Date and ZonedDateTime date conversions", () => {
      const sbStart = instant("2026-01-01T00:00:00Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 0,);
      for (
        const value of [
          new Date("2026-01-01T00:01:00Z",),
          instant("2026-01-01T00:01:00Z",).toZonedDateTimeISO("UTC",),
        ]
      ) {
        assertThrows(
          () => iv.dateToIndex(value as unknown as Instant,),
          TjArgumentError,
          "date must be an Instant",
        );
      }
    });

    it("returns exact Instants for positive and negative indices", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 0,);

      assertEquals(
        iv.indexToDate(-1,).toString(),
        "2025-12-31T23:59:00.123456789Z",
      );
      assertEquals(
        iv.indexToDate(0,).toString(),
        "2026-01-01T00:00:00.123456789Z",
      );
      assertEquals(
        iv.indexToDate(2,).toString(),
        "2026-01-01T00:02:00.123456789Z",
      );
    });
  });

  describe("to_s", () => {
    it("renders exact slot boundaries through the UTC compatibility format", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2, 5,);

      assertEquals(
        iv.to_s(),
        "2026-01-01-00:02-+0000 - 2026-01-01-00:05-+0000",
      );
    });

    it("renders a degenerate interval with identical endpoints", () => {
      const sbStart = instant("2026-01-01T00:00:00.123456789Z",);
      const iv = new ScoreboardInterval(sbStart, 60, 2,);

      assertEquals(
        iv.to_s(),
        "2026-01-01-00:02-+0000 - 2026-01-01-00:02-+0000",
      );
    });
  });
});
