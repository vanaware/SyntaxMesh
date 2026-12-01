import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { TjArgumentError, } from "../../src/model/errors.ts";
import { Scoreboard, } from "../../src/time/scoreboard.ts";
import { type Instant, temporal, } from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";

function instant(value: string,): Instant {
  return temporal.Instant.from(value,);
}

describe("Scoreboard Temporal contract", () => {
  describe("constructor", () => {
    it("stores exact Instant bounds and counts both range endpoints", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:02:00.000000001Z",);
      const sb = new Scoreboard<string>(start, end, 60,);

      assertEquals(sb.startDate instanceof temporal.Instant, true,);
      assertEquals(sb.endDate instanceof temporal.Instant, true,);
      assertEquals(sb.startDate.toString(), start.toString(),);
      assertEquals(sb.endDate.toString(), end.toString(),);
      assertEquals(sb.size, 3,);
    });

    it("uses the exact nanosecond span when rounding up slots", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:00:00.000000003Z",);
      const sb = new Scoreboard<number>(start, end, 1, 0,);

      assertEquals(sb.size, 2,);
      assertEquals(sb.get(0,), 0,);
      assertEquals(sb.get(1,), 0,);
    });

    it("rejects Date and ZonedDateTime bounds", () => {
      const start = instant("2026-01-01T00:00:00Z",);
      const end = instant("2026-01-01T00:01:00Z",);

      assertThrows(
        () =>
          new Scoreboard(
            new Date(start.toString(),) as unknown as Instant,
            end,
            60,
          ),
        TjArgumentError,
        "startDate must be an Instant",
      );
      assertThrows(
        () =>
          new Scoreboard(
            start,
            instant("2026-01-01T00:00:00Z",).toZonedDateTimeISO(
              "UTC",
            ) as unknown as Instant,
            60,
          ),
        TjArgumentError,
        "endDate must be an Instant",
      );
    });

    it("compares equal and reversed bounds at nanosecond precision", () => {
      const start = instant("2026-01-01T00:00:00.000000002Z",);

      assertThrows(
        () => new Scoreboard(start, start, 1,),
        TjArgumentError,
        "endDate must be after startDate",
      );
      assertThrows(
        () =>
          new Scoreboard(
            start,
            instant("2026-01-01T00:00:00.000000001Z",),
            1,
          ),
        TjArgumentError,
        "endDate must be after startDate",
      );
    });

    it("requires a positive integer resolution", () => {
      const start = instant("2026-01-01T00:00:00Z",);
      const end = instant("2026-01-01T00:01:00Z",);

      for (const resolution of [0, -1, 1.5, Number.NaN,]) {
        assertThrows(
          () => new Scoreboard(start, end, resolution,),
          TjArgumentError,
          "resolution must be a positive integer",
        );
      }
      assertThrows(
        () =>
          new Scoreboard(
            start,
            end,
            "60" as unknown as number,
          ),
        TjArgumentError,
        "resolution must be a positive integer",
      );
    });
  });

  describe("slot boundaries", () => {
    it("returns exact Instant boundaries without losing nanoseconds", () => {
      const start = instant("2026-01-01T00:00:00.123456789Z",);
      const end = instant("2026-01-01T00:02:00.123456789Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      const first = sb.idxToDate(0,);
      const second = sb.idxToDate(1,);
      const last = sb.idxToDate(2,);

      assertEquals(first instanceof temporal.Instant, true,);
      assertEquals(first.toString(), "2026-01-01T00:00:00.123456789Z",);
      assertEquals(second.toString(), "2026-01-01T00:01:00.123456789Z",);
      assertEquals(last.toString(), "2026-01-01T00:02:00.123456789Z",);
    });

    it("clamps out-of-range indices to the exact board bounds", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:02:00.000000001Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      assertEquals(sb.idxToDate(-1, true,).toString(), start.toString(),);
      assertEquals(sb.idxToDate(sb.size, true,).toString(), end.toString(),);
    });

    it("rejects out-of-range indices when clamping is disabled", () => {
      const start = instant("2026-01-01T00:00:00Z",);
      const end = instant("2026-01-01T00:02:00Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      assertThrows(
        () => sb.idxToDate(-1,),
        TjArgumentError,
        "Index -1 is out of scoreboard range",
      );
      assertThrows(
        () => sb.idxToDate(sb.size,),
        TjArgumentError,
        `Index ${sb.size} is out of scoreboard range`,
      );
    });
  });

  describe("date indexing", () => {
    it("truncates exact nanoseconds into the containing slot", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:02:00.000000001Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      assertEquals(
        sb.dateToIdx(instant("2026-01-01T00:00:59.999999999Z",),),
        0,
      );
      assertEquals(
        sb.dateToIdx(instant("2026-01-01T00:01:00.000000001Z",),),
        1,
      );
      assertEquals(
        sb.dateToIdx(instant("2026-01-01T00:01:59.999999999Z",),),
        1,
      );
      assertEquals(sb.dateToIdx(end,), 2,);
    });

    it("clamps dates outside the board to the first or last slot", () => {
      const start = instant("2026-01-01T00:00:00Z",);
      const end = instant("2026-01-01T00:02:00Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      assertEquals(
        sb.dateToIdx(instant("2025-12-31T23:59:59Z",), true,),
        0,
      );
      assertEquals(
        sb.dateToIdx(instant("2026-01-01T00:03:00Z",), true,),
        sb.size - 1,
      );
    });

    it("rejects dates outside the board when clamping is disabled", () => {
      const start = instant("2026-01-01T00:00:00Z",);
      const end = instant("2026-01-01T00:01:30Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      assertThrows(
        () => sb.dateToIdx(instant("2025-12-31T23:59:59Z",), false,),
        TjArgumentError,
        "is out of project time range",
      );
      assertThrows(
        () => sb.dateToIdx(instant("2026-01-01T00:01:31Z",), false,),
        TjArgumentError,
        "is out of project time range",
      );
    });

    it("rejects Date and ZonedDateTime values", () => {
      const start = instant("2026-01-01T00:00:00Z",);
      const end = instant("2026-01-01T00:01:00Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);

      assertThrows(
        () => sb.dateToIdx(new Date(start.toString(),) as unknown as Instant,),
        TjArgumentError,
        "date must be an Instant",
      );
      assertThrows(
        () =>
          sb.dateToIdx(
            instant("2026-01-01T00:00:00Z",).toZonedDateTimeISO(
              "UTC",
            ) as unknown as Instant,
          ),
        TjArgumentError,
        "date must be an Instant",
      );
    });
  });

  describe("date-based access", () => {
    it("reads and writes the slot containing an exact Instant", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:02:00.000000001Z",);
      const sb = new Scoreboard<string>(start, end, 60, "empty",);
      const date = instant("2026-01-01T00:01:00.000000001Z",);

      sb.setByDate(date, "booked",);

      assertEquals(sb.get(1,), "booked",);
      assertEquals(sb.getByDate(date,), "booked",);
    });
  });

  describe("interval collection", () => {
    it("preserves nanosecond precision in collected Instant endpoints", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:03:00.000000001Z",);
      const sb = new Scoreboard<number>(start, end, 60, 0,);
      sb.set(1, 1,);
      sb.set(2, 1,);

      const result = sb.collectIntervals(
        new TimeInterval(start, end,),
        60,
        (value,) => value === 1,
      );

      assertEquals(result.length, 1,);
      assertEquals(
        result[0]!.start.toString(),
        "2026-01-01T00:01:00.000000001Z",
      );
      assertEquals(
        result[0]!.end.toString(),
        "2026-01-01T00:03:00.000000001Z",
      );
    });
  });

  describe("inspection", () => {
    it("renders slot boundaries as ISO Instants", () => {
      const start = instant("2026-01-01T00:00:00.000000001Z",);
      const end = instant("2026-01-01T00:01:00.000000001Z",);
      const sb = new Scoreboard<string>(start, end, 60, "booked",);

      assertEquals(
        sb.inspect(),
        "2026-01-01T00:00:00.000000001Z: booked\n" +
          "2026-01-01T00:01:00.000000001Z: booked\n",
      );
    });
  });
});
