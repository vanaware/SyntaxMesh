import { assertEquals, assertInstanceOf, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";

describe("Temporal DST policy", () => {
  it("shifts a nonexistent spring local time forward", async () => {
    const { plainDateTimeToZonedDateTime, temporal, } = await import(
      "../../src/time/temporal.ts?dst-gap"
    );
    const local = temporal.PlainDateTime.from("2026-03-08T02:30:00",);
    const zoned = plainDateTimeToZonedDateTime(local, "America/New_York",);

    assertInstanceOf(zoned, temporal.ZonedDateTime,);
    assertEquals(
      zoned.toString(),
      "2026-03-08T03:30:00-04:00[America/New_York]",
    );
    assertEquals(zoned.toInstant().toString(), "2026-03-08T07:30:00Z",);
  });

  it("chooses the earlier offset for an ambiguous fall local time", async () => {
    const { plainDateTimeToZonedDateTime, temporal, } = await import(
      "../../src/time/temporal.ts?dst-fold"
    );
    const local = temporal.PlainDateTime.from("2026-11-01T01:30:00",);
    const zoned = plainDateTimeToZonedDateTime(local, "America/New_York",);

    assertEquals(
      zoned.toString(),
      "2026-11-01T01:30:00-04:00[America/New_York]",
    );
    assertEquals(zoned.toInstant().toString(), "2026-11-01T05:30:00Z",);
  });

  it("applies the same gap policy in the southern hemisphere", async () => {
    const { plainDateTimeToZonedDateTime, temporal, } = await import(
      "../../src/time/temporal.ts?dst-south"
    );
    const local = temporal.PlainDateTime.from("2018-11-04T00:30:00",);
    const zoned = plainDateTimeToZonedDateTime(local, "America/Sao_Paulo",);

    assertEquals(
      zoned.toString(),
      "2018-11-04T01:30:00-02:00[America/Sao_Paulo]",
    );
    assertEquals(zoned.toInstant().toString(), "2018-11-04T03:30:00Z",);
  });

  it("preserves historical offsets that include seconds", async () => {
    const { plainDateTimeToZonedDateTime, temporal, } = await import(
      "../../src/time/temporal.ts?dst-history"
    );
    const local = temporal.PlainDateTime.from("1883-11-18T12:00:00",);
    const zoned = plainDateTimeToZonedDateTime(local, "America/New_York",);

    assertEquals(zoned.offset, "-04:56:02",);
    assertEquals(
      zoned.toString(),
      "1883-11-18T12:00:00-04:56[America/New_York]",
    );
    assertEquals(zoned.toInstant().toString(), "1883-11-18T16:56:02Z",);
  });
});
