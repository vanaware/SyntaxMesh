import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { TjArgumentError, } from "../../src/model/errors.ts";
import { type Comparable, Interval, } from "../../src/time/interval.ts";
import { IntervalList, } from "../../src/time/interval-list.ts";
import { type Instant, parseInstant, } from "../../src/time/temporal.ts";

describe("IntervalList", () => {
  describe("extends Array with Symbol.species", () => {
    it("is an instance of Array", () => {
      const list = new IntervalList<Interval<number>>();
      assertEquals(list instanceof Array, true,);
    });

    it("Symbol.species is Array", () => {
      assertEquals(IntervalList[Symbol.species], Array,);
    });
  });

  describe("append", () => {
    it("appends an interval without validation", () => {
      const list = new IntervalList<Interval<number>>();
      list.append(new Interval(0, 1,),);
      list.append(new Interval(1, 2,),);
      assertEquals(list.length, 2,);
      assertEquals(list[0]!.start, 0,);
      assertEquals(list[1]!.end, 2,);
    });
  });

  describe("push", () => {
    it("throws when intervals overlap", () => {
      const list = new IntervalList<Interval<number>>();
      list.push(new Interval(0, 2,),);
      assertThrows(() => list.push(new Interval(1, 3,),));
    });

    it("merges intervals that share a boundary", () => {
      const list = new IntervalList<Interval<number>>();
      list.push(new Interval(0, 1,),);
      list.push(new Interval(1, 2,),);
      assertEquals(list.length, 1,);
      assertEquals(list[0]!.start, 0,);
      assertEquals(list[0]!.end, 2,);
    });

    it("appends non-overlapping intervals", () => {
      const list = new IntervalList<Interval<number>>();
      list.push(new Interval(0, 1,),);
      list.push(new Interval(2, 3,),);
      assertEquals(list.length, 2,);
    });

    it("handles empty list", () => {
      const list = new IntervalList<Interval<number>>();
      list.push(new Interval(0, 1,),);
      assertEquals(list.length, 1,);
    });

    it("merges touching Instant intervals at nanosecond precision", () => {
      const list = new IntervalList<Interval<Instant>>();
      const start = parseInstant("2026-01-01T00:00:00.000000001Z",);
      const boundary = parseInstant("2026-01-01T00:00:00.000000002Z",);
      const end = parseInstant("2026-01-01T00:00:00.000000003Z",);

      list.push(new Interval(start, boundary,),);
      list.push(new Interval(boundary, end,),);

      assertEquals(list.length, 1,);
      assertEquals(
        list[0]!.start.toString(),
        "2026-01-01T00:00:00.000000001Z",
      );
      assertEquals(list[0]!.end.toString(), "2026-01-01T00:00:00.000000003Z",);
    });

    it("keeps Instant intervals ordered when separated by one nanosecond", () => {
      const list = new IntervalList<Interval<Instant>>();
      const start = parseInstant("2026-01-01T00:00:00.000000001Z",);
      const end = parseInstant("2026-01-01T00:00:00.000000002Z",);
      const later = parseInstant("2026-01-01T00:00:00.000000003Z",);

      list.push(new Interval(start, end,),);
      list.push(new Interval(later, later.add({ nanoseconds: 1, },),),);

      assertEquals(list.length, 2,);
      assertEquals(
        list[0]!.start.toString(),
        "2026-01-01T00:00:00.000000001Z",
      );
      assertEquals(
        list[1]!.start.toString(),
        "2026-01-01T00:00:00.000000003Z",
      );
    });
  });

  describe("intersect", () => {
    it("returns empty IntervalList when no overlap", () => {
      const a = new IntervalList<Interval<number>>();
      a.push(new Interval(0, 1,),);
      const b = new IntervalList<Interval<number>>();
      b.push(new Interval(2, 3,),);
      const res = a.intersect(b,);
      assertEquals(res.length, 0,);
      assertEquals(res instanceof IntervalList, true,);
    });

    it("returns identical intervals when fully overlapping", () => {
      const a = new IntervalList<Interval<number>>();
      a.push(new Interval(0, 5,),);
      const b = new IntervalList<Interval<number>>();
      b.push(new Interval(0, 5,),);
      const res = a.intersect(b,);
      assertEquals(res.length, 1,);
      assertEquals(res[0]!.start, 0,);
      assertEquals(res[0]!.end, 5,);
    });

    it("returns partial overlap", () => {
      const a = new IntervalList<Interval<number>>();
      a.push(new Interval(0, 3,),);
      const b = new IntervalList<Interval<number>>();
      b.push(new Interval(2, 5,),);
      const res = a.intersect(b,);
      assertEquals(res.length, 1,);
      assertEquals(res[0]!.start, 2,);
      assertEquals(res[0]!.end, 3,);
    });

    it("handles multiple intervals in both lists", () => {
      const a = new IntervalList<Interval<number>>();
      a.push(new Interval(0, 2,),);
      a.push(new Interval(4, 6,),);
      const b = new IntervalList<Interval<number>>();
      b.push(new Interval(1, 5,),);
      const res = a.intersect(b,);
      assertEquals(res.length, 2,);
      assertEquals(res[0]!.start, 1,);
      assertEquals(res[0]!.end, 2,);
      assertEquals(res[1]!.start, 4,);
      assertEquals(res[1]!.end, 5,);
    });

    it("handles intervals with equal starts", () => {
      const a = new IntervalList<Interval<number>>();
      a.push(new Interval(0, 3,),);
      const b = new IntervalList<Interval<number>>();
      b.push(new Interval(0, 5,),);
      const res = a.intersect(b,);
      assertEquals(res.length, 1,);
      assertEquals(res[0]!.start, 0,);
      assertEquals(res[0]!.end, 3,);
    });

    it("works with Instant", () => {
      const t1 = parseInstant("2026-01-01T00:00:00Z",);
      const t2 = parseInstant("2026-01-01T02:00:00Z",);
      const t3 = parseInstant("2026-01-01T01:00:00Z",);
      const t4 = parseInstant("2026-01-01T03:00:00Z",);
      const a = new IntervalList<Interval<Instant>>();
      a.push(new Interval(t1, t2,),);
      const b = new IntervalList<Interval<Instant>>();
      b.push(new Interval(t3, t4,),);
      const res = a.intersect(b,);
      assertEquals(res.length, 1,);
      assertEquals(res[0]!.start.toString(), "2026-01-01T01:00:00Z",);
      assertEquals(res[0]!.end.toString(), "2026-01-01T02:00:00Z",);
    });

    it("intersects Instant intervals at nanosecond precision", () => {
      const a = new IntervalList<Interval<Instant>>();
      a.push(
        new Interval(
          parseInstant("2026-01-01T00:00:00.000000001Z",),
          parseInstant("2026-01-01T00:00:00.000000004Z",),
        ),
      );
      const b = new IntervalList<Interval<Instant>>();
      b.push(
        new Interval(
          parseInstant("2026-01-01T00:00:00.000000002Z",),
          parseInstant("2026-01-01T00:00:00.000000003Z",),
        ),
      );

      const res = a.intersect(b,);

      assertEquals(res.length, 1,);
      assertEquals(res[0]!.start.toString(), "2026-01-01T00:00:00.000000002Z",);
      assertEquals(res[0]!.end.toString(), "2026-01-01T00:00:00.000000003Z",);
    });
  });

  describe("bound kind validation", () => {
    it("rejects mixed bound kinds when pushing", () => {
      const list = new IntervalList<Interval<Comparable>>();
      list.push(new Interval(1, 2,),);
      const start = parseInstant("2026-01-01T00:00:00Z",);
      const end = parseInstant("2026-01-01T00:01:00Z",);

      assertThrows(
        () => list.push(new Interval(start, end,),),
        TjArgumentError,
        "Class mismatch",
      );
    });

    it("rejects mixed bound kinds when intersecting", () => {
      const numbers = new IntervalList<Interval<Comparable>>();
      numbers.push(new Interval(1, 2,),);
      const instants = new IntervalList<Interval<Comparable>>();
      instants.push(
        new Interval(
          parseInstant("2026-01-01T00:00:00Z",),
          parseInstant("2026-01-01T00:01:00Z",),
        ),
      );

      assertThrows(
        () => numbers.intersect(instants,),
        TjArgumentError,
        "Class mismatch",
      );
    });
  });

  describe("smoke test", () => {
    it("merges 100 ascending intervals into one", () => {
      const list = new IntervalList<Interval<number>>();
      for (let i = 0; i < 100; i++) {
        list.push(new Interval(i, i + 1,),);
      }
      assertEquals(list.length, 1,);
      assertEquals(list[0]!.start, 0,);
      assertEquals(list[0]!.end, 100,);
    });
  });
});
