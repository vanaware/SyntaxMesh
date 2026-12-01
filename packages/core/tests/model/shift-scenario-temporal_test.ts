/**
 * 25.4.6 — Temporal contract for shifts and leave allowances.
 *
 * Shift membership is evaluated at an absolute `Instant`; allowance grant dates
 * and balance windows are calendar `PlainDate` values. No legacy date-time type
 * is part of either public contract.
 *
 * @see docs/syntaxmesh/decisoes/043-temporal-api.md
 * @see docs/syntaxmesh/fases/fase-25-temporal-api.md (5.2)
 */

import { assertEquals, assertInstanceOf, assertThrows, } from "@std/assert";
import { beforeEach, describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import { WorkingHours, } from "../../src/calendar/working-hours.ts";
import {
  Leave,
  LeaveAllowance,
  LeaveAllowanceList,
  type LeaveTypeLike,
} from "../../src/model/leave.ts";
import { TjArgumentError, } from "../../src/model/errors.ts";
import { Project, } from "../../src/model/project.ts";
import { ShiftScenario, } from "../../src/model/shift-scenario.ts";
import { Shift as ShiftProperty, } from "../../src/model/shift.ts";
import {
  type Instant,
  type PlainDate,
  temporal,
} from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { parseTjDate, } from "../../src/time/temporal.ts";

function instant(value: string,): Instant {
  return temporal.Instant.from(value,);
}

function plainDate(value: string,): PlainDate {
  return temporal.PlainDate.from(value,);
}

function balanceOrError(
  list: LeaveAllowanceList,
  start: PlainDate,
  end: PlainDate,
): unknown {
  try {
    return list.balance("annual", start, end,);
  } catch (error) {
    return error;
  }
}

function renderedOrError(allowance: LeaveAllowance,): unknown {
  try {
    return allowance.to_s();
  } catch (error) {
    return error;
  }
}

describe("ShiftScenario Temporal contract", () => {
  let project: Project;
  let shift: ShiftProperty;
  let scenario: ShiftScenario;

  beforeEach(() => {
    project = new Project("temporal", "Temporal", "1.0", false, {
      timezone: "UTC",
    },);
    shift = new ShiftProperty(project, "shift1", "Shift 1", null,);
    scenario = shift.scenarioData(0,);
  },);

  it("accepts only Instant values for shift and leave membership", () => {
    assertType<IsExact<ShiftScenario["onShift"], (date: Instant,) => boolean>>(
      true,
    );
    assertType<IsExact<ShiftScenario["onLeave"], (date: Instant,) => boolean>>(
      true,
    );
  });

  it("evaluates working hours at exact Instant boundaries", () => {
    const start = instant("2026-01-05T00:00:00Z",);
    const end = instant("2026-01-06T00:00:00Z",);
    const workingHours = new WorkingHours(3600, start, end, "UTC",);
    workingHours.setWorkingHours(1, [[
      temporal.PlainTime.from("09:00",),
      temporal.PlainTime.from("17:00",),
    ],],);
    shift.setForScenario("workinghours", workingHours, 0,);

    assertEquals(scenario.onShift(instant("2026-01-05T09:00:00Z",),), true,);
    assertEquals(scenario.onShift(instant("2026-01-05T17:00:00Z",),), false,);
  });

  it("rejects zoned values for shift membership", () => {
    const date = instant("2026-01-05T12:00:00Z",);
    const zoned = date.toZonedDateTimeISO("UTC",) as unknown as Instant;

    assertThrows(() => scenario.onShift(zoned,), TjArgumentError,);
  });

  it("evaluates leaves with half-open Instant interval semantics", () => {
    const leave = new Leave(
      "holiday",
      new TimeInterval(
        instant("2026-01-05T12:00:00Z",),
        instant("2026-01-05T13:00:00Z",),
      ),
    );
    shift.setForScenario("leaves", [leave,], 0,);

    assertEquals(scenario.onLeave(instant("2026-01-05T12:00:00Z",),), true,);
    assertEquals(scenario.onLeave(instant("2026-01-05T13:00:00Z",),), false,);
  });

  it("rejects zoned values for leave membership", () => {
    shift.setForScenario("leaves", [
      new Leave(
        "holiday",
        new TimeInterval(
          instant("2026-01-05T00:00:00Z",),
          instant("2026-01-06T00:00:00Z",),
        ),
      ),
    ], 0,);
    const date = instant("2026-01-05T12:00:00Z",);
    const zoned = date.toZonedDateTimeISO("UTC",) as unknown as Instant;

    assertThrows(() => scenario.onLeave(zoned,), TjArgumentError,);
  });
});

describe("LeaveAllowance Temporal contract", () => {
  it("stores PlainDate grant dates and accepts PlainDate balance windows", () => {
    assertType<
      IsExact<Pick<LeaveAllowance, "date">, { readonly date: PlainDate }>
    >(true,);
    assertType<
      IsExact<
        LeaveAllowanceList["balance"],
        (
          type: LeaveTypeLike,
          startDate: PlainDate,
          endDate: PlainDate,
        ) => number
      >
    >(true,);
  });

  it("round-trips a canonical PlainDate allowance", () => {
    const date = plainDate("2026-01-01",);
    const allowance = new LeaveAllowance("annual", date, 10,);

    assertInstanceOf(allowance.date, temporal.PlainDate,);
    assertEquals(allowance.date.toString(), "2026-01-01",);
    assertEquals(renderedOrError(allowance,), "annual 2026-01-01 10",);
  });

  it("rejects a ZonedDateTime allowance date", () => {
    const legacy = parseTjDate("2026-01-01", "UTC",) as unknown as PlainDate;

    assertThrows(
      () => new LeaveAllowance("annual", legacy, 10,),
      TjArgumentError,
    );
  });

  it("uses half-open PlainDate windows for balances", () => {
    const list = new LeaveAllowanceList();
    list.push(new LeaveAllowance("annual", plainDate("2026-01-01",), 10,),);
    list.push(new LeaveAllowance("annual", plainDate("2026-02-01",), 5,),);

    assertEquals(
      balanceOrError(list, plainDate("2026-01-01",), plainDate("2026-02-01",),),
      10,
    );
    assertEquals(
      balanceOrError(list, plainDate("2026-02-01",), plainDate("2026-03-01",),),
      5,
    );
    assertEquals(
      balanceOrError(list, plainDate("2026-01-01",), plainDate("2026-03-01",),),
      15,
    );
  });

  it("rejects legacy balance windows", () => {
    const list = new LeaveAllowanceList();
    const legacy = parseTjDate("2026-01-01", "UTC",) as unknown as PlainDate;

    assertThrows(
      () => list.balance("annual", legacy, plainDate("2026-02-01",),),
      TjArgumentError,
    );
  });
});
