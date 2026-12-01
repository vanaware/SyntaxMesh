import { assertEquals, assertInstanceOf, assertThrows, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { TjArgumentError, } from "../../src/model/errors.ts";

describe("Temporal duration parsing", () => {
  it("normalizes TJP units into Temporal.Duration", async () => {
    const { parseDuration, temporal, } = await import(
      "../../src/time/temporal.ts?duration"
    );

    const cases = [
      ["45s", "PT45S",],
      ["30min", "PT30M",],
      ["1.5h", "PT1H30M",],
      ["1.5d", "P1DT12H",],
      ["2w", "P14D",],
      ["1m", "P1M",],
      ["1y", "P1Y",],
    ] as const;

    for (const [input, expected,] of cases) {
      const duration = parseDuration(input,);
      assertInstanceOf(duration, temporal.Duration,);
      assertEquals(duration.toString(), expected,);
    }
  });

  it("rejects malformed, negative, and fractional calendar units", async () => {
    const { parseDuration, } = await import(
      "../../src/time/temporal.ts?duration"
    );

    assertThrows(() => parseDuration("1x",), TjArgumentError,);
    assertThrows(() => parseDuration("-1h",), TjArgumentError,);
    assertThrows(() => parseDuration("1.5m",), TjArgumentError,);
  });
});

describe("Temporal duration totals", () => {
  it("totals exact units without relativeTo", async () => {
    const { durationTotal, parseDuration, } = await import(
      "../../src/time/temporal.ts?duration"
    );

    assertEquals(
      durationTotal(parseDuration("1.5h",), "minutes",),
      90,
    );
  });

  it("totals months and years with an explicit relativeTo", async () => {
    const { durationTotal, parseDuration, temporal, } = await import(
      "../../src/time/temporal.ts?duration"
    );

    assertEquals(
      durationTotal(
        parseDuration("1m",),
        "days",
        temporal.PlainDate.from("2024-01-31",),
      ),
      29,
    );
    assertEquals(
      durationTotal(
        parseDuration("1y",),
        "days",
        temporal.PlainDate.from("2024-02-29",),
      ),
      365,
    );
  });

  it("rejects month and year totals without relativeTo", async () => {
    const { durationTotal, parseDuration, } = await import(
      "../../src/time/temporal.ts?duration"
    );

    assertThrows(
      () => durationTotal(parseDuration("1m",), "days",),
      TjArgumentError,
    );
    assertThrows(
      () => durationTotal(parseDuration("1y",), "hours",),
      TjArgumentError,
    );
  });
});
