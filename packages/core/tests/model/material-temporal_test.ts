/**
 * 25.4.18 — Temporal contract for material period calculations.
 *
 * Reporting windows are ZonedDateTime values in the project timezone. Material
 * bookings are measured through their BookingTail and absolute interval starts.
 */

import { assertEquals, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import { Material, } from "../../src/model/material.ts";
import { MaterialAllocation, } from "../../src/model/material-allocation.ts";
import { MaterialBooking, } from "../../src/model/material-booking.ts";
import { Task, } from "../../src/model/task.ts";
import { temporal, type ZonedDateTime, } from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { createTestProject, } from "../fixtures/create-test-project.ts";

function zdt(value: string,): ZonedDateTime {
  return temporal.ZonedDateTime.from(`${value}T00:00:00Z[UTC]`,);
}

function interval(start: string, end: string,): TimeInterval {
  return new TimeInterval(
    temporal.Instant.from(`${start}T00:00:00Z`,),
    temporal.Instant.from(`${end}T00:00:00Z`,),
  );
}

describe("Material Temporal period contract", () => {
  it("filters allocations with canonical task schedule dates", () => {
    const project = createTestProject(1,);
    const material = new Material(project, "steel", "kg", 25,);
    const inside = new Task(project, "inside", "Inside", null,);
    inside.setForScenario("start", zdt("2026-01-01",), 0,);
    inside.setForScenario("end", zdt("2026-01-10",), 0,);
    inside.setForScenario(
      "materialallocations",
      [new MaterialAllocation(material, 100, "distributed", undefined, 30,),],
      0,
    );
    const outside = new Task(project, "outside", "Outside", null,);
    outside.setForScenario("start", zdt("2026-01-20",), 0,);
    outside.setForScenario("end", zdt("2026-01-30",), 0,);
    outside.setForScenario(
      "materialallocations",
      [new MaterialAllocation(material, 50, "distributed", undefined, 30,),],
      0,
    );

    assertEquals(
      material.allocatedQuantityInPeriod(
        0,
        zdt("2026-01-01",),
        zdt("2026-01-15",),
      ),
      100,
    );
    assertEquals(
      material.scheduledCostInPeriod(
        0,
        zdt("2026-01-01",),
        zdt("2026-01-15",),
      ),
      3000,
    );
  });

  it("counts partial temporal booking quantity and cost through BookingTail", () => {
    const project = createTestProject(1,);
    const material = new Material(project, "steel", "kg", 25,);
    const task = new Task(project, "t", "T", null,);
    task.setForScenario("start", zdt("2026-01-01",), 0,);
    task.setForScenario("end", zdt("2026-12-31",), 0,);
    const allocation = new MaterialAllocation(
      material,
      100,
      "distributed",
      undefined,
      7,
    );
    task.setForScenario("materialallocations", [allocation,], 0,);
    const booking = new MaterialBooking(
      material,
      "t",
      10,
      zdt("2026-01-01",),
      undefined,
      task,
      {
        modifier: "perday",
        intervals: [interval("2026-01-01", "2026-01-04",),],
      },
    );
    task.setForScenario("materialbookings", [booking,], 0,);

    assertEquals(
      material.consumedQuantityInPeriod(
        0,
        zdt("2026-01-02",),
        zdt("2026-01-03",),
      ),
      20,
    );
    assertEquals(
      material.actualCostInPeriod(0, zdt("2026-01-02",), zdt("2026-01-03",),),
      140,
    );
    assertEquals(
      material.totalCostInPeriod(0, zdt("2026-01-02",), zdt("2026-01-03",),),
      840,
    );
  });

  it("filters stock points with Temporal query bounds", () => {
    const project = createTestProject(1,);
    const material = new Material(project, "steel", "kg", 5,);
    const before = new MaterialBooking(
      material,
      null,
      4,
      zdt("2025-12-31",),
    );
    const booking = new MaterialBooking(
      material,
      null,
      10,
      zdt("2026-01-15",),
    );
    const after = new MaterialBooking(
      material,
      null,
      6,
      zdt("2026-02-01",),
    );
    material.setForScenario("stockbookings", [before, booking, after,], 0,);

    assertEquals(
      material.stockQuantityInPeriod(
        0,
        zdt("2026-01-01",),
        zdt("2026-01-31",),
      ),
      10,
    );
    assertEquals(
      material.stockCostInPeriod(0, zdt("2026-01-01",), zdt("2026-01-31",),),
      50,
    );
  });

  it("counts partial temporal stock quantity and cost", () => {
    const project = createTestProject(1,);
    const material = new Material(project, "steel", "kg", 5,);
    const booking = new MaterialBooking(
      material,
      null,
      10,
      zdt("2026-01-01",),
      undefined,
      null,
      {
        modifier: "perday",
        intervals: [interval("2026-01-01", "2026-01-04",),],
      },
    );
    material.setForScenario("stockbookings", [booking,], 0,);

    assertEquals(
      material.stockQuantityInPeriod(
        0,
        zdt("2026-01-02",),
        zdt("2026-01-03",),
      ),
      20,
    );
    assertEquals(
      material.stockCostInPeriod(0, zdt("2026-01-02",), zdt("2026-01-03",),),
      100,
    );
  });

  it("publishes ZonedDateTime material period signatures", () => {
    type PeriodMethod = (
      scIdx: number,
      start: ZonedDateTime | null,
      end: ZonedDateTime | null,
    ) => number;

    assertType<IsExact<Material["allocatedQuantityInPeriod"], PeriodMethod>>(
      true,
    );
    assertType<IsExact<Material["consumedQuantityInPeriod"], PeriodMethod>>(
      true,
    );
    assertType<IsExact<Material["scheduledCostInPeriod"], PeriodMethod>>(true,);
    assertType<IsExact<Material["actualCostInPeriod"], PeriodMethod>>(true,);
    assertType<IsExact<Material["totalCostInPeriod"], PeriodMethod>>(true,);
    assertType<IsExact<Material["stockQuantityInPeriod"], PeriodMethod>>(true,);
    assertType<IsExact<Material["stockCostInPeriod"], PeriodMethod>>(true,);
  });
});
