import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { compat, } from "../../src/compat.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { type Instant, temporal, } from "../../src/time/temporal.ts";

const at = (seconds: number,): Instant =>
  temporal.Instant.fromEpochMilliseconds(seconds * 1000,);

describe("TimeInterval", () => {
  describe("constructor", () => {
    it("creates from single Instant", () => {
      const t = at(100,);
      const iv = new TimeInterval(t,);
      assertEquals(iv.start, t,);
      assertEquals(iv.end, t,);
    });

    it("creates from TimeInterval copy", () => {
      const t = at(100,);
      const iv1 = new TimeInterval(t,);
      const iv2 = new TimeInterval(iv1,);
      assertEquals(iv2.start, t,);
      assertEquals(iv2.end, t,);
    });

    it("creates from two Instant arguments", () => {
      const start = at(100,);
      const end = at(200,);
      const iv = new TimeInterval(start, end,);
      assertEquals(iv.start, start,);
      assertEquals(iv.end, end,);
    });

    it("throws on invalid single argument", () => {
      assertThrows(
        () => new TimeInterval("not a date" as unknown as Instant,),
        Error,
        "Illegal argument 1",
      );
    });

    it("throws on invalid start type", () => {
      const end = at(200,);
      assertThrows(
        () => new TimeInterval("not a date" as unknown as Instant, end,),
        Error,
        "Interval start must be a date",
      );
    });

    it("throws on invalid end type", () => {
      const start = at(100,);
      assertThrows(
        () => new TimeInterval(start, "not a date" as unknown as Instant,),
        Error,
        "Interval end must be a date",
      );
    });

    it("throws on too many arguments", () => {
      const start = at(100,);
      const end = at(200,);
      assertThrows(
        () => new TimeInterval(start, end, at(300,),),
        Error,
        "Too many arguments",
      );
    });
  });

  describe("duration", () => {
    it("returns an exact Temporal Duration", () => {
      const start = at(100,);
      const end = at(250,);
      const iv = new TimeInterval(start, end,);
      assertEquals(iv.duration().toString(), "PT2M30S",);
    });

    it("returns a zero Duration for the same start and end", () => {
      const t = at(100,);
      const iv = new TimeInterval(t,);
      assertEquals(iv.duration().toString(), "PT0S",);
    });
  });

  describe("to_s", () => {
    it("formats as start - end", () => {
      const start = at(100,);
      const end = at(200,);
      const iv = new TimeInterval(start, end,);
      assertEquals(
        iv.to_s(),
        "1970-01-01-00:01:40-+0000 - 1970-01-01-00:03:20-+0000",
      );
    });

    it("renders in UTC (no process-global timezone dependency)", () => {
      const iv = new TimeInterval(at(100,), at(200,),);
      assertEquals(
        iv.to_s(),
        "1970-01-01-00:01:40-+0000 - 1970-01-01-00:03:20-+0000",
      );
    });

    it("preserves corrected formatting when Ruby bug compatibility is disabled", () => {
      const previous = compat.keepRubyBugs;
      compat.keepRubyBugs = false;
      try {
        const iv = new TimeInterval(at(100,), at(200,),);

        assertEquals(
          iv.to_s(),
          "1970-01-01 00:01:40 +0000 - 1970-01-01 00:03:20 +0000",
        );
      } finally {
        compat.keepRubyBugs = previous;
      }
    });
  });

  describe("setters", () => {
    it("sets start", () => {
      const start = at(100,);
      const end = at(200,);
      const iv = new TimeInterval(start, end,);
      const newStart = at(150,);
      iv.start = newStart;
      assertEquals(iv.start, newStart,);
    });

    it("sets end", () => {
      const start = at(100,);
      const end = at(200,);
      const iv = new TimeInterval(start, end,);
      const newEnd = at(250,);
      iv.end = newEnd;
      assertEquals(iv.end, newEnd,);
    });
  });

  describe("static fromSingle", () => {
    it("creates TimeInterval from single Instant", () => {
      const t = at(100,);
      const iv = TimeInterval.fromSingle(t,);
      assertEquals(iv.start, t,);
      assertEquals(iv.end, t,);
    });
  });

  describe("static fromInterval", () => {
    it("creates TimeInterval from Interval<Instant>", () => {
      const start = at(100,);
      const end = at(200,);
      const iv = new TimeInterval(start, end,);
      const ti = TimeInterval.fromInterval(iv,);
      assertEquals(ti.start, start,);
      assertEquals(ti.end, end,);
    });
  });
});
