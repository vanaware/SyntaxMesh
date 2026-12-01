import { assert, assertEquals, assertStrictEquals, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import type {
  Duration,
  Instant,
  PlainDate,
  PlainDateTime,
  PlainTime,
  TemporalRuntime,
  ZonedDateTime,
} from "../../src/time/mod.ts";

type TemporalAdapter = typeof import("../../src/time/temporal.ts");

function snapshot(adapter: TemporalAdapter,) {
  const date: PlainDate = adapter.parseDate("2024-02-29",);
  const plainDateTime: PlainDateTime = adapter.temporal.PlainDateTime.from(
    date,
  );
  const plainTime: PlainTime = adapter.temporal.PlainTime.from("12:30",);
  const zoned: ZonedDateTime = adapter.parseDateTime(
    "2026-03-08-02:30:00",
    "America/New_York",
  );
  const instant: Instant = zoned.toInstant();
  const duration: Duration = adapter.parseDuration("1.5h",);
  const relativeTo = adapter.temporal.PlainDate.from("2024-01-31",);
  return {
    date: date.toString(),
    plainDateTime: plainDateTime.toString(),
    plainTime: plainTime.toString(),
    zoned: zoned.toString(),
    instant: instant.toString(),
    fixedOffset: adapter.parseInstant(
      "2026-01-15-14:30--0300",
    ).toString(),
    duration: duration.toString(),
    monthTotal: adapter.durationTotal(
      adapter.parseDuration("1m",),
      "days",
      relativeTo,
    ),
    utc: adapter.validateTimeZone("UTC",),
  };
}

describe("Temporal adapter public API and runtime parity", () => {
  it("exports the intended adapter API from time/mod.ts", async () => {
    const api = await import("../../src/time/mod.ts");

    assertEquals(typeof api.parseDate, "function",);
    assertEquals(typeof api.parseDateTime, "function",);
    assertEquals(typeof api.parseInstant, "function",);
    assertEquals(typeof api.parseDuration, "function",);
    assertEquals(typeof api.durationTotal, "function",);
    assertEquals(typeof api.validateTimeZone, "function",);
    const runtime: TemporalRuntime = api.temporal;
    assert(runtime,);
  });

  it("matches native and polyfill results without changing globalThis", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "Temporal",
    );
    assert(descriptor?.configurable,);

    try {
      const native = await import("../../src/time/temporal.ts?parity-native");
      const nativeResult = snapshot(native,);

      assert(Reflect.deleteProperty(globalThis, "Temporal",),);
      const fallback = await import(
        "../../src/time/temporal.ts?parity-fallback"
      );
      const fallbackResult = snapshot(fallback,);

      assertEquals(fallbackResult, nativeResult,);
      assertEquals(globalThis.Temporal, undefined,);
    } finally {
      Object.defineProperty(globalThis, "Temporal", descriptor,);
    }

    assertStrictEquals(globalThis.Temporal, descriptor?.value,);
  });
});
