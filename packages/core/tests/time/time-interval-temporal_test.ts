import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { Interval, } from "../../src/time/interval.ts";
import { IntervalList, } from "../../src/time/interval-list.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { type Duration, parseInstant, } from "../../src/time/temporal.ts";

const start = parseInstant("2026-01-01T00:00:00Z",);
const end = parseInstant("2026-01-01T00:02:30Z",);
const later = parseInstant("2026-01-01T00:05:00Z",);

describe("TimeInterval Temporal contract", () => {
  it("creates a degenerate interval from one Instant", () => {
    const interval = new TimeInterval(start,);

    assertEquals(interval.start.toString(), "2026-01-01T00:00:00Z",);
    assertEquals(interval.end.toString(), "2026-01-01T00:00:00Z",);
  });

  it("copies the Instant endpoints of another TimeInterval", () => {
    const original = new TimeInterval(start, end,);
    const copy = new TimeInterval(original,);

    assertEquals(copy.start.toString(), "2026-01-01T00:00:00Z",);
    assertEquals(copy.end.toString(), "2026-01-01T00:02:30Z",);
  });

  it("creates a half-open interval from two Instants", () => {
    const interval = new TimeInterval(start, end,);
    const inside = parseInstant("2026-01-01T00:01:00Z",);

    assertEquals(interval.contains(start,), true,);
    assertEquals(interval.contains(inside,), true,);
    assertEquals(interval.contains(end,), false,);
    assertEquals(interval.overlaps(new TimeInterval(end, later,),), false,);
  });

  it("returns an exact Temporal Duration", () => {
    const interval = new TimeInterval(start, end,);
    const duration: Duration = interval.duration();

    assertEquals(duration.toString(), "PT2M30S",);
  });

  it("returns a zero Duration for a degenerate interval", () => {
    const interval = new TimeInterval(start,);

    assertEquals(interval.duration().toString(), "PT0S",);
  });

  it("rejects reversed Instant bounds", () => {
    assertThrows(
      () => new TimeInterval(end, start,),
      Error,
      "Invalid interval",
    );
  });

  it("compares Instant bounds at nanosecond precision", () => {
    const first = parseInstant("2026-01-01T00:00:00.000000001Z",);
    const second = parseInstant("2026-01-01T00:00:00.000000002Z",);

    assertEquals(new TimeInterval(first, second,).contains(first,), true,);
    assertThrows(
      () => new TimeInterval(second, first,),
      Error,
      "Invalid interval",
    );
  });

  it("rejects values that are not Instants", () => {
    assertThrows(
      () => new TimeInterval("2026-01-01T00:00:00Z",),
      Error,
      "Illegal argument 1",
    );
    assertThrows(
      () => new TimeInterval(start.toZonedDateTimeISO("UTC",),),
      Error,
      "Illegal argument 1",
    );
    assertThrows(
      () => new TimeInterval(start, "2026-01-01T00:02:30Z",),
      Error,
      "Interval end must be a date",
    );
  });

  it("accepts Instant endpoints through its setters", () => {
    const interval = new TimeInterval(start, end,);
    const newStart = parseInstant("2026-01-01T00:00:30Z",);
    const newEnd = parseInstant("2026-01-01T00:03:00Z",);

    interval.start = newStart;
    interval.end = newEnd;

    assertEquals(interval.start.toString(), "2026-01-01T00:00:30Z",);
    assertEquals(interval.end.toString(), "2026-01-01T00:03:00Z",);
  });

  it("merges touching Instant intervals in an IntervalList", () => {
    const list = new IntervalList<TimeInterval>();
    list.push(new TimeInterval(start, end,),);
    list.push(new TimeInterval(end, later,),);

    assertEquals(list.length, 1,);
    assertEquals(list[0]!.start.toString(), "2026-01-01T00:00:00Z",);
    assertEquals(list[0]!.end.toString(), "2026-01-01T00:05:00Z",);
  });

  it("builds TimeIntervals through its static factories", () => {
    const single = TimeInterval.fromSingle(start,);
    const converted = TimeInterval.fromInterval(new Interval(start, end,),);

    assertEquals(single.start.toString(), "2026-01-01T00:00:00Z",);
    assertEquals(single.end.toString(), "2026-01-01T00:00:00Z",);
    assertEquals(converted.start.toString(), "2026-01-01T00:00:00Z",);
    assertEquals(converted.end.toString(), "2026-01-01T00:02:30Z",);
  });
});
