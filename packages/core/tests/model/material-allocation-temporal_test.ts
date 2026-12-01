/**
 * 25.5.3 — Temporal calendar arithmetic for material allocations.
 *
 * Allocation periods are inclusive `PlainDate` report windows converted from
 * absolute interval bounds through the project timezone. DST changes the
 * elapsed duration of a local day, never the number of calendar days covered.
 */

import { describe, it, } from "@std/testing/bdd";
import { assertEquals, } from "@std/assert";
import { type DistributionContext, } from "../../src/accounting/distribution.ts";
import { Material, } from "../../src/model/material.ts";
import { MaterialAllocation, } from "../../src/model/material-allocation.ts";
import { Project, } from "../../src/model/project.ts";
import { Task, } from "../../src/model/task.ts";
import {
  type PlainDate,
  temporal,
  type ZonedDateTime,
} from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";

function zoned(value: string, timeZone: string,): ZonedDateTime {
  return temporal.ZonedDateTime.from(`${value}[${timeZone}]`,);
}

function interval(start: ZonedDateTime, end: ZonedDateTime,): TimeInterval {
  return new TimeInterval(start.toInstant(), end.toInstant(),);
}

function projectFixture(timeZone: string,): Project {
  return new Project("material-temporal", "Material Temporal", "1.0", false, {
    timezone: timeZone,
    clock: () => temporal.Instant.from("2026-01-01T00:00:00Z",),
  },);
}

function taskFixture(
  project: Project,
  start: ZonedDateTime,
  end: ZonedDateTime,
): Task {
  const task = new Task(project, "task", "Task", null,);
  task.setForScenario("start", start, 0,);
  task.setForScenario("end", end, 0,);
  return task;
}

function context(
  overrides: Partial<DistributionContext> = {},
): DistributionContext {
  return {
    timebasis: "length",
    isWorkingCalendarDay: (day: PlainDate,) => day.dayOfWeek <= 5,
    leaves: [],
    weekStartsMonday: true,
    workingHoursPerDay: 8,
    ...overrides,
  };
}

describe("MaterialAllocation Temporal calendar periods", () => {
  it("classifies absolute bounds with the project timezone", () => {
    const project = projectFixture("America/New_York",);
    const material = new Material(project, "steel", "kg", 10,);
    const task = taskFixture(
      project,
      zoned("2026-01-01T00:00:00", "America/New_York",),
      zoned("2026-01-02T00:00:00", "America/New_York",),
    );
    const allocation = new MaterialAllocation(material, 5, "onstart",);
    allocation.attach(task, 0, context(),);

    const localFirstDay = temporal.Instant.from("2026-01-02T04:30:00Z",);
    assertEquals(
      allocation.quantityIn(new TimeInterval(localFirstDay,),),
      5,
    );
    assertEquals(
      allocation.quantityIn(
        new TimeInterval(temporal.Instant.from("2026-01-02T05:00:00Z",),),
      ),
      0,
    );
  });

  it("counts both calendar endpoints across a 23-hour DST day", () => {
    const timeZone = "America/New_York";
    const project = projectFixture(timeZone,);
    const material = new Material(project, "steel", "kg", 10,);
    const task = taskFixture(
      project,
      zoned("2026-03-07T00:00:00", timeZone,),
      zoned("2026-03-10T00:00:00", timeZone,),
    );
    const allocation = new MaterialAllocation(material, 2.5, "perday",);
    allocation.attach(task, 0, context({ timebasis: "duration", },),);

    const period = interval(
      zoned("2026-03-07T00:00:00", timeZone,),
      zoned("2026-03-10T00:00:00", timeZone,),
    );
    assertEquals(allocation.quantityIn(period,), 10,);
  });

  it("uses inclusive PlainDate leaves and distribution blocks", () => {
    const timeZone = "UTC";
    const project = projectFixture(timeZone,);
    const material = new Material(project, "steel", "kg", 10,);
    const task = taskFixture(
      project,
      zoned("2026-06-01T00:00:00", timeZone,),
      zoned("2026-06-05T00:00:00", timeZone,),
    );
    const allocation = new MaterialAllocation(
      material,
      100,
      "distribution",
      [0.5, 0.5,],
    );
    allocation.attach(
      task,
      0,
      context({
        leaves: [{
          start: temporal.PlainDate.from("2026-06-03",),
          end: temporal.PlainDate.from("2026-06-03",),
        },],
      },),
    );

    assertEquals(
      allocation.quantityIn(
        interval(
          zoned("2026-06-01T00:00:00", timeZone,),
          zoned("2026-06-05T00:00:00", timeZone,),
        ),
      ),
      100,
    );
    assertEquals(
      allocation.quantityIn(
        interval(
          zoned("2026-06-04T00:00:00", timeZone,),
          zoned("2026-06-05T00:00:00", timeZone,),
        ),
      ),
      50,
    );
    assertEquals(
      allocation.quantityIn(
        interval(
          zoned("2026-06-03T00:00:00", timeZone,),
          zoned("2026-06-03T00:00:00", timeZone,),
        ),
      ),
      0,
    );
  });

  it("includes the task end date for onend", () => {
    const timeZone = "UTC";
    const project = projectFixture(timeZone,);
    const material = new Material(project, "steel", "kg", 10,);
    const task = taskFixture(
      project,
      zoned("2026-06-01T00:00:00", timeZone,),
      zoned("2026-06-05T00:00:00", timeZone,),
    );
    const allocation = new MaterialAllocation(material, 75, "onend",);
    allocation.attach(task, 0, context(),);

    assertEquals(
      allocation.quantityIn(
        interval(
          zoned("2026-06-05T00:00:00", timeZone,),
          zoned("2026-06-05T00:00:00", timeZone,),
        ),
      ),
      75,
    );
    assertEquals(
      allocation.quantityIn(
        interval(
          zoned("2026-06-04T00:00:00", timeZone,),
          zoned("2026-06-04T00:00:00", timeZone,),
        ),
      ),
      0,
    );
  });
});
