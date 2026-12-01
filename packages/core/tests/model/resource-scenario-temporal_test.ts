/**
 * 25.4.6 — Temporal contract for resource leave summaries.
 *
 * Query windows are project-zoned date-times; leave intervals retain exact
 * `Instant` endpoints, and leave allowances use calendar `PlainDate` values.
 *
 * @see docs/syntaxmesh/decisoes/043-temporal-api.md
 * @see docs/syntaxmesh/fases/fase-25-temporal-api.md (5.2)
 */

import { assertEquals, assertInstanceOf, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import {
  Leave,
  LeaveAllowance,
  LeaveAllowanceList,
  LeaveList,
} from "../../src/model/leave.ts";
import { Project, } from "../../src/model/project.ts";
import {
  type ResourceScenario,
  type ResourceScenarioQuery,
} from "../../src/model/resource-scenario.ts";
import { Resource, } from "../../src/model/resource.ts";
import { IntervalList, } from "../../src/time/interval-list.ts";
import {
  durationTotal,
  type Instant,
  plainDateToZonedDateTime,
  temporal,
  type ZonedDateTime,
} from "../../src/time/temporal.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";

function resourceFixture(): {
  project: Project;
  resource: Resource;
  scenario: ResourceScenario;
  start: ZonedDateTime;
  end: ZonedDateTime;
} {
  const project = new Project("temporal", "Temporal", "1.0", false, {
    timezone: "Australia/Sydney",
  },);
  const start = plainDateToZonedDateTime(
    temporal.PlainDate.from("2026-01-01",),
    project.timezone,
  );
  const end = plainDateToZonedDateTime(
    temporal.PlainDate.from("2026-01-07",),
    project.timezone,
  );
  project.set("start", start,);
  project.set("end", end,);
  project.set("scheduleGranularity", 3600,);
  project.set("dailyWorkingHours", 8,);
  project.set("timeFormat", "%Y-%m-%d",);

  const resource = new Resource(project, "r1", "R1", null,);
  const leaves = new LeaveList();
  leaves.push(
    new Leave(
      "annual",
      new TimeInterval(
        temporal.Instant.from("2026-01-04T22:00:00Z",),
        temporal.Instant.from("2026-01-05T06:00:00Z",),
      ),
    ),
  );
  resource.setForScenario("leaves", leaves, 0,);
  const scenario = resource.scenarioData(0,);
  scenario.initScoreboard();
  return { project, resource, scenario, start, end, };
}

function queryWindow(
  project: Project,
  start: ZonedDateTime,
  end: ZonedDateTime,
): ResourceScenarioQuery {
  return {
    start,
    end,
    startIdx: project.dateToIdx(start,),
    endIdx: project.dateToIdx(end,),
    numberFormat: null,
    currencyFormat: null,
    sortable: null,
    numerical: null,
    string: null,
    rti: null,
    scaleDuration(value: number,): string {
      return String(value,);
    },
    scaleLoad(value: number,): string {
      return String(value,);
    },
    assignList(items: string[],): void {
      this.string = items.join(", ",);
    },
    dup(): ResourceScenarioQuery {
      return { ...this, };
    },
  };
}

function annualLeaveBalance(
  scenario: ResourceScenario,
  query: ResourceScenarioQuery,
): unknown {
  try {
    scenario.query_annualleavebalance(query,);
    return query.numerical;
  } catch (error) {
    return error;
  }
}

describe("ResourceScenario Temporal contract", () => {
  it("uses project-zoned ZonedDateTime query windows", () => {
    type ExpectedQueryWindow = {
      readonly start: ZonedDateTime | null;
      readonly end: ZonedDateTime | null;
    };

    assertType<
      IsExact<
        Pick<ResourceScenarioQuery, "start" | "end">,
        ExpectedQueryWindow
      >
    >(true,);
    assertType<
      IsExact<
        Parameters<ResourceScenario["query_duties"]>[0],
        ResourceScenarioQuery
      >
    >(true,);
    assertType<
      IsExact<
        ResourceScenario["collectLeaveIntervals"],
        (
          interval: TimeInterval,
          type: number | string,
        ) => IntervalList<TimeInterval>
      >
    >(true,);
  });

  it("collects leave intervals with exact Instant endpoints and Duration", () => {
    const { project, scenario, start, end, } = resourceFixture();
    const intervals = scenario.collectLeaveIntervals(
      new TimeInterval(start.toInstant(), end.toInstant(),),
      "annual",
    );

    assertEquals(intervals.length, 1,);
    const interval = intervals[0]!;
    assertInstanceOf(interval.start, temporal.Instant,);
    assertInstanceOf(interval.end, temporal.Instant,);
    assertEquals(
      interval.start.epochNanoseconds,
      temporal.Instant.from("2026-01-04T22:00:00Z",).epochNanoseconds,
    );
    assertEquals(
      interval.end.epochNanoseconds,
      temporal.Instant.from("2026-01-05T06:00:00Z",).epochNanoseconds,
    );
    assertEquals(durationTotal(interval.duration(), "hours",), 8,);
  });

  it("formats leave summary dates in the project timezone", () => {
    const { project, scenario, start, end, } = resourceFixture();
    const query = queryWindow(project, start, end,);

    scenario.query_annualleavelist(query,);

    assertEquals(query.string, "2026-01-05 (1.0)",);
  });

  it("combines ZonedDateTime query windows with PlainDate allowances", () => {
    const { project, resource, scenario, start, end, } = resourceFixture();
    const allowances = new LeaveAllowanceList();
    allowances.push(
      new LeaveAllowance(
        "annual",
        temporal.PlainDate.from("2026-01-01",),
        40,
      ),
    );
    resource.setForScenario("leaveallowances", allowances, 0,);
    const query = queryWindow(project, start, end,);

    assertEquals(annualLeaveBalance(scenario, query,), 4,);
  });
});
