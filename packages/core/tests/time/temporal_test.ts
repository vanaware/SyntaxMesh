import { Temporal as PolyfillTemporal, } from "@js-temporal/polyfill";
import {
  assert,
  assertEquals,
  assertInstanceOf,
  assertStrictEquals,
  assertThrows,
} from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { TjArgumentError, } from "../../src/model/errors.ts";

describe("Temporal runtime selector", () => {
  it("selects native Temporal without changing globalThis", async () => {
    const native = globalThis.Temporal;
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "Temporal",);
    assert(native,);

    const { temporal, } = await import("../../src/time/temporal.ts");

    assertStrictEquals(temporal, native,);
    assertStrictEquals(globalThis.Temporal, native,);
    assertEquals(
      Object.getOwnPropertyDescriptor(globalThis, "Temporal",),
      descriptor,
    );
  });

  it("selects the polyfill without installing it on globalThis", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "Temporal",);
    if (!descriptor?.configurable) {
      throw new Error(
        "Global Temporal must be configurable for fallback proof",
      );
    }

    try {
      assert(Reflect.deleteProperty(globalThis, "Temporal",),);

      const { temporal, } = await import(
        "../../src/time/temporal.ts?fallback"
      );

      assertStrictEquals(temporal, PolyfillTemporal,);
      assertEquals(globalThis.Temporal, undefined,);
      assertEquals(
        temporal.Instant.fromEpochMilliseconds(0,).toString(),
        "1970-01-01T00:00:00Z",
      );
    } finally {
      Object.defineProperty(globalThis, "Temporal", descriptor,);
    }
  });
});

describe("Temporal parsing", () => {
  it("parses date-only values as PlainDate", async () => {
    const { parseDate, temporal, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    const date = parseDate("2024-02-29",);

    assertInstanceOf(date, temporal.PlainDate,);
    assertEquals(date.toString(), "2024-02-29",);
  });

  it("parses local date-time values in an explicit project timezone", async () => {
    const { parseDateTime, temporal, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    const dateTime = parseDateTime(
      "2026-01-15-14:30",
      "America/Sao_Paulo",
    );

    assertInstanceOf(dateTime, temporal.ZonedDateTime,);
    assertEquals(
      dateTime.toString(),
      "2026-01-15T14:30:00-03:00[America/Sao_Paulo]",
    );
  });

  it("parses local date-time seconds in UTC", async () => {
    const { parseDateTime, temporal, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    const dateTime = parseDateTime("2026-01-15-14:30:45", "UTC",);

    assertInstanceOf(dateTime, temporal.ZonedDateTime,);
    assertEquals(
      dateTime.toString(),
      "2026-01-15T14:30:45+00:00[UTC]",
    );
  });

  it("parses a positive fixed offset as an Instant", async () => {
    const { parseInstant, temporal, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    const instant = parseInstant("2026-01-15-14:30+0300",);

    assertInstanceOf(instant, temporal.Instant,);
    assertEquals(instant.toString(), "2026-01-15T11:30:00Z",);
  });

  it("parses a negative fixed offset as an Instant", async () => {
    const { parseInstant, temporal, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    const instant = parseInstant("2026-01-15-14:30--0300",);

    assertInstanceOf(instant, temporal.Instant,);
    assertEquals(instant.toString(), "2026-01-15T17:30:00Z",);
  });

  it("parses ISO Z and legacy zero-offset values as Instants", async () => {
    const { parseInstant, temporal, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    const iso = parseInstant("2026-01-15T14:30:00Z",);
    const legacy = parseInstant("2026-01-15-14:30-+0000",);

    assertInstanceOf(iso, temporal.Instant,);
    assertInstanceOf(legacy, temporal.Instant,);
    assertEquals(iso.toString(), "2026-01-15T14:30:00Z",);
    assertEquals(legacy.toString(), "2026-01-15T14:30:00Z",);
  });

  it("rejects invalid calendar dates with TjArgumentError", async () => {
    const { parseDate, parseDateTime, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    assertThrows(() => parseDate("2023-02-29",), TjArgumentError,);
    assertThrows(
      () => parseDateTime("2026-04-31-14:30", "UTC",),
      TjArgumentError,
    );
  });

  it("rejects invalid clock times with TjArgumentError", async () => {
    const { parseDateTime, parseInstant, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    assertThrows(
      () => parseDateTime("2026-01-15-24:00", "UTC",),
      TjArgumentError,
    );
    assertThrows(
      () => parseDateTime("2026-01-15-14:30:60", "UTC",),
      TjArgumentError,
    );
    assertThrows(
      () => parseInstant("2026-01-15-14:30:60+0300",),
      TjArgumentError,
    );
  });

  it("rejects invalid fixed offsets with TjArgumentError", async () => {
    const { parseInstant, } = await import(
      "../../src/time/temporal.ts?parsing"
    );

    assertThrows(
      () => parseInstant("2026-01-15-14:30+2460",),
      TjArgumentError,
    );
    assertThrows(
      () => parseInstant("2026-01-15-14:30+1500",),
      TjArgumentError,
    );
  });
});

describe("Temporal timezone validation and conversion", () => {
  it("accepts IANA zones and rejects invalid or fixed-offset zones", async () => {
    const { validateTimeZone, } = await import(
      "../../src/time/temporal.ts?conversion"
    );

    assertEquals(validateTimeZone("UTC",), "UTC",);
    assertEquals(
      validateTimeZone("America/Sao_Paulo",),
      "America/Sao_Paulo",
    );
    assertThrows(() => validateTimeZone("Not/A_Zone",), TjArgumentError,);
    assertThrows(() => validateTimeZone("+03:00",), TjArgumentError,);
  });

  it("rejects a fixed offset as a project timezone", async () => {
    const { parseDateTime, } = await import(
      "../../src/time/temporal.ts?conversion"
    );

    assertThrows(
      () => parseDateTime("2026-01-15-14:30", "+03:00",),
      TjArgumentError,
    );
  });

  it("converts PlainDate to zoned midnight and an Instant", async () => {
    const {
      plainDateToZonedDateTime,
      temporal,
      zonedDateTimeToInstant,
    } = await import("../../src/time/temporal.ts?conversion");

    const date = temporal.PlainDate.from("2026-01-15",);
    const zoned = plainDateToZonedDateTime(date, "America/Sao_Paulo",);
    const instant = zonedDateTimeToInstant(zoned,);

    assertInstanceOf(zoned, temporal.ZonedDateTime,);
    assertInstanceOf(instant, temporal.Instant,);
    assertEquals(
      zoned.toString(),
      "2026-01-15T00:00:00-03:00[America/Sao_Paulo]",
    );
    assertEquals(instant.toString(), "2026-01-15T03:00:00Z",);
  });

  it("converts an Instant to an explicit zone and round trips", async () => {
    const {
      instantToZonedDateTime,
      temporal,
      zonedDateTimeToInstant,
    } = await import("../../src/time/temporal.ts?conversion");

    const instant = temporal.Instant.from("2026-01-15T12:00:00Z",);
    const zoned = instantToZonedDateTime(instant, "America/Sao_Paulo",);
    const roundTrip = instantToZonedDateTime(
      zonedDateTimeToInstant(zoned,),
      "America/Sao_Paulo",
    );

    assertEquals(
      zoned.toString(),
      "2026-01-15T09:00:00-03:00[America/Sao_Paulo]",
    );
    assertEquals(roundTrip.toString(), zoned.toString(),);
  });

  it("derives PlainDate in the explicit zone instead of UTC", async () => {
    const {
      instantToZonedDateTime,
      temporal,
      zonedDateTimeToPlainDate,
    } = await import("../../src/time/temporal.ts?conversion");

    const instant = temporal.Instant.from("2026-01-15T02:30:00Z",);
    const zoned = instantToZonedDateTime(instant, "America/Sao_Paulo",);
    const date = zonedDateTimeToPlainDate(zoned,);

    assertInstanceOf(date, temporal.PlainDate,);
    assertEquals(date.toString(), "2026-01-14",);
  });
});
