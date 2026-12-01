/**
 * Fase 25.6.1 — Contrato de formatação temporal na fronteira de relatórios.
 *
 * Os relatórios recebem datas do parser ou valores canônicos
 * (`ZonedDateTime`/`Instant`/`PlainDate`). Antes de
 * `formatTemporal` (que só entende `ZonedDateTime`), todo valor passa pelo
 * adaptador de fronteira único `queryDateFromLegacy`. Este teste trava o
 * contrato dessa fronteira: data, hora, offset e fuso do projeto são
 * preservados independentemente do tipo de entrada, e a conversão é
 * estável (mesmo instante → mesma string).
 *
 * @see docs/syntaxmesh/fases/fase-25-temporal-api-tarefas.md (25.6.1 / 25.6.2)
 * @see packages/core/src/query/query-date-format.ts (`queryDateFromLegacy`)
 */
import { describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, assertThrows, } from "@std/assert";
import {
  formatQueryDate,
  queryDateFromLegacy,
} from "../../src/query/query-date-format.ts";
import {
  formatTemporal,
  instantToZonedDateTime,
  parseInstant,
  plainDateToZonedDateTime,
  temporal,
} from "../../src/time/temporal.ts";

const TZ = "America/New_York";

/** Formatea un valor de informe a traves de la frontera canonica. */
function reportFormat(value: unknown, format: string,): string {
  const zoned = queryDateFromLegacy(value, TZ,);
  assert(zoned !== null, "expected a zoned boundary value",);
  return formatTemporal(zoned, format,);
}

describe("Report temporal boundary formatting (25.6.1)", () => {
  const anchor = parseInstant("2026-06-15T14:30:45Z",); // 10:30:45 EDT (-0400)

  it("normalizes a canonical Instant to the project timezone", () => {
    const zoned = queryDateFromLegacy(anchor, TZ,);
    assertEquals(zoned!.timeZoneId, TZ,);
    // Verao nos EUA: UTC-4 → 10:30 no horario local.
    assertEquals(zoned!.hour, 10,);
    assertEquals(zoned!.month, 6,);
    assertEquals(zoned!.day, 15,);
    assertEquals(zoned!.toInstant().epochNanoseconds, anchor.epochNanoseconds,);
  });

  it("keeps an already-zoned value in the project timezone", () => {
    const zoned = instantToZonedDateTime(anchor, TZ,);
    const round = queryDateFromLegacy(zoned, TZ,);
    assertEquals(
      round!.toInstant().epochNanoseconds,
      anchor.epochNanoseconds,
    );
    assertEquals(round!.timeZoneId, TZ,);
  });

  it("formats date, hour and offset identically across input types", () => {
    const fromInstant = reportFormat(anchor, "%Y-%m-%d %H:%M:%S %z",);
    const fromZoned = reportFormat(
      instantToZonedDateTime(anchor, TZ,),
      "%Y-%m-%d %H:%M:%S %z",
    );
    assertEquals(fromInstant, "2026-06-15 10:30:45 -0400",);
    assertEquals(fromZoned, fromInstant,);
  });

  it("renders the zone abbreviation and 12-hour clock from the project zone", () => {
    // %Z usa Intl no fuso do projeto; %I/%p sao relogio de 12 horas.
    const text = reportFormat(anchor, "%I:%M %p %Z",);
    assertEquals(text, "10:30 AM EDT",);
  });

  it("formats a PlainDate at local midnight in the project zone", () => {
    const date = temporal.PlainDate.from("2026-06-15",);
    const zoned = plainDateToZonedDateTime(date, TZ,);
    // PlainDate nao tem instante: a fronteira o ancora na meia-noite local.
    assertEquals(
      formatTemporal(zoned, "%Y-%m-%d %H:%M:%S %z",),
      "2026-06-15 00:00:00 -0400",
    );
    assertEquals(zoned.hour, 0,);
  });

  it("returns null for null and undefined boundary values", () => {
    assertEquals(queryDateFromLegacy(null, TZ,), null,);
    assertEquals(queryDateFromLegacy(undefined, TZ,), null,);
  });

  it("throws for a genuinely unsupported date type", () => {
    assertThrows(
      () => queryDateFromLegacy("2026-06-15", TZ,),
      Error,
      "Unsupported query date type",
    );
  });

  it("formatQueryDate honors an explicit report format", () => {
    const zoned = instantToZonedDateTime(anchor, TZ,);
    assertEquals(
      formatQueryDate(zoned, "%Y-%m-%d %H:%M:%S %z",),
      "2026-06-15 10:30:45 -0400",
    );
  });
});
