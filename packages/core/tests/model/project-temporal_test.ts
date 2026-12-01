import { assertEquals, assertInstanceOf, assertThrows, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import { TjArgumentError, } from "../../src/model/errors.ts";
import {
  Project,
  type ProjectTemporalOptions,
} from "../../src/model/project.ts";
import {
  type Instant,
  type PlainDate,
  temporal,
  type ZonedDateTime,
} from "../../src/time/temporal.ts";
import { TestClock, } from "../time/test-clock.ts";

describe("Project temporal contract", () => {
  it("exposes timezone, now, start, and end with canonical Temporal types", () => {
    type ExpectedProjectTemporalProperties = {
      readonly timezone: string;
      readonly now: Instant;
      readonly start: ZonedDateTime | null;
      readonly end: ZonedDateTime | null;
    };

    assertType<
      IsExact<
        Pick<
          Project,
          "timezone" | "now" | "start" | "end"
        >,
        ExpectedProjectTemporalProperties
      >
    >(true,);
    assertType<
      IsExact<
        Project["dateToIdx"],
        (
          date: Instant | ZonedDateTime | PlainDate,
          forceIntoProject?: boolean,
        ) => number
      >
    >(true,);
    assertType<
      IsExact<Project["idxToDate"], (sbIdx: number,) => ZonedDateTime>
    >(true,);

    const options: ProjectTemporalOptions = {
      timezone: "UTC",
      clock: () => temporal.Instant.from("2026-01-15T12:00:00Z",),
    };
    assertEquals(options.timezone, "UTC",);
  });

  it("defaults to UTC and an Instant now without host timezone state", () => {
    const project = new Project("temporal", "Temporal", "1.0",);

    assertEquals(project.timezone, "UTC",);
    assertEquals(project.get("timezone",), "UTC",);
    assertInstanceOf(project.now, temporal.Instant,);
    assertInstanceOf(project.get("now",), temporal.Instant,);
    assertEquals(project.start, null,);
    assertEquals(project.end, null,);
  });

  it("uses an explicit IANA timezone and injected Instant clock", () => {
    const clock = new TestClock("2026-01-15T12:00:00Z",);
    const project = new Project("temporal", "Temporal", "1.0", false, {
      timezone: "America/New_York",
      clock: clock.now,
    },);

    assertEquals(project.timezone, "America/New_York",);
    assertEquals(project.get("timezone",), "America/New_York",);
    assertEquals(project.now.toString(), "2026-01-15T12:00:00Z",);
    assertEquals(project.get("now",), project.now,);
  });

  it("stores project bounds as ZonedDateTime values in the project timezone", () => {
    const project = new Project("temporal", "Temporal", "1.0", false, {
      timezone: "America/New_York",
    },);
    const start = temporal.ZonedDateTime.from(
      "2026-01-05T09:00:00-05:00[America/New_York]",
    );
    const end = temporal.ZonedDateTime.from(
      "2026-01-16T17:00:00-05:00[America/New_York]",
    );

    project.set("start", start,);
    project.set("end", end,);

    assertEquals(project.start, start,);
    assertEquals(project.end, end,);
    assertEquals(project.get("start",), start,);
    assertEquals(project.get("end",), end,);
  });

  it("converts existing bounds when the project timezone changes", () => {
    const project = new Project("temporal", "Temporal", "1.0",);
    const start = temporal.ZonedDateTime.from(
      "2026-01-05T09:00:00Z[UTC]",
    );
    const end = temporal.ZonedDateTime.from(
      "2026-01-16T17:00:00Z[UTC]",
    );
    project.set("start", start,);
    project.set("end", end,);

    project.set("timezone", "America/New_York",);

    assertEquals(project.start?.timeZoneId, "America/New_York",);
    assertEquals(project.end?.timeZoneId, "America/New_York",);
    assertEquals(project.start?.toInstant(), start.toInstant(),);
    assertEquals(project.end?.toInstant(), end.toInstant(),);
  });

  it("converts canonical Temporal dates to and from scoreboard indices", () => {
    const project = new Project("temporal", "Temporal", "1.0",);
    const start = temporal.ZonedDateTime.from(
      "2026-01-05T00:00:00Z[UTC]",
    );
    const end = temporal.ZonedDateTime.from(
      "2026-01-08T00:00:00Z[UTC]",
    );
    project.set("start", start,);
    project.set("end", end,);

    const first = project.idxToDate(0,);
    assertInstanceOf(first, temporal.ZonedDateTime,);
    assertEquals(first.toString(), start.toString(),);
    assertEquals(project.dateToIdx(start,), 0,);
    assertEquals(
      project.dateToIdx(temporal.PlainDate.from("2026-01-06",),),
      24,
    );
    assertEquals(
      project.dateToIdx(temporal.Instant.from("2026-01-07T00:00:00Z",),),
      48,
    );
  });

  it("derives scheduling granularity from an explicit timezone", () => {
    assertEquals(Project.maxScheduleGranularity(), 3600,);
    assertEquals(Project.maxScheduleGranularity("America/New_York",), 3600,);
    assertEquals(Project.maxScheduleGranularity("Asia/Kathmandu",), 900,);
  });

  it("stores now as an Instant and rejects invalid temporal attributes", () => {
    const project = new Project("temporal", "Temporal", "1.0",);
    const now = temporal.Instant.from("2026-01-15T12:00:00Z",);

    project.set("now", now,);

    assertEquals(project.now, now,);
    assertEquals(project.get("now",), now,);
    assertThrows(() => project.set("timezone", "-03:00",), TjArgumentError,);
    assertThrows(
      () => project.set("timezone", "Not/A_TimeZone",),
      TjArgumentError,
    );
    assertThrows(() => project.set("timezone", 3,), TjArgumentError,);
    assertThrows(
      () => project.set("now", now.toZonedDateTimeISO("UTC",),),
      TjArgumentError,
    );
    assertThrows(() => project.set("start", now,), TjArgumentError,);
    assertThrows(() => project.set("end", "2026-01-16",), TjArgumentError,);
    const legacy = new Date(now.epochMilliseconds,);
    assertThrows(() => project.set("now", legacy,), TjArgumentError,);
    assertThrows(() => project.set("start", legacy,), TjArgumentError,);
    assertThrows(() => project.set("end", legacy,), TjArgumentError,);
  });
});
