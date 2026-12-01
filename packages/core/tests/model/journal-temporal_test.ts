/**
 * 25.4.18 — Temporal contract for journal dates and query windows.
 *
 * Journal entries are stored in the project timezone. Legacy parser dates are
 * normalized at the temporary adapter boundary, while rendering keeps the
 * existing strftime behavior until the dedicated report-formatting migration.
 */

import { assertEquals, assertInstanceOf, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import {
  Journal,
  JournalEntry,
  type JournalQueryLike,
} from "../../src/model/journal.ts";
import { legacyJournalQuery, } from "../../src/model/journal-query-adapter.ts";
import { Task, } from "../../src/model/task.ts";
import { Query, } from "../../src/query/query.ts";
import { temporal, type ZonedDateTime, } from "../../src/time/temporal.ts";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import { parseTjDate, } from "../../src/time/temporal.ts";

function utc(value: string,): ZonedDateTime {
  return temporal.ZonedDateTime.from(`${value}T00:00:00Z[UTC]`,);
}

function legacy(value: string,): ZonedDateTime {
  return parseTjDate(value, "UTC",);
}

describe("Journal Temporal contract", () => {
  it("stores ZonedDateTime entry dates in the project timezone", () => {
    const project = createTestProject(1,);
    project.set("timezone", "America/New_York",);
    const date = temporal.ZonedDateTime.from("2026-01-01T02:00:00Z[UTC]",);

    const entry = new JournalEntry(project.journal, date, "zoned", null,);

    assertInstanceOf(entry.date, temporal.ZonedDateTime,);
    assertEquals(entry.date.timeZoneId, "America/New_York",);
    assertEquals(
      entry.date.toString(),
      "2025-12-31T21:00:00-05:00[America/New_York]",
    );
    assertEquals(entry.date.toInstant(), date.toInstant(),);
  });

  it("normalizes legacy parser dates at the journal boundary", () => {
    const project = createTestProject(1,);
    project.set("timezone", "America/New_York",);
    const instant = temporal.Instant.from("2026-01-01T02:00:00Z",);
    const date = { toInstant: () => instant, };

    const entry = new JournalEntry(project.journal, date, "legacy", null,);

    assertInstanceOf(entry.date, temporal.ZonedDateTime,);
    assertEquals(entry.date.timeZoneId, "America/New_York",);
    assertEquals(entry.date.toInstant(), date.toInstant(),);
  });

  it("defaults a standalone journal to UTC", () => {
    const journal = new Journal();
    const date = temporal.ZonedDateTime.from(
      "2026-01-01T02:00:00+05:00[Asia/Karachi]",
    );

    const entry = new JournalEntry(journal, date, "standalone", null,);

    assertInstanceOf(entry.date, temporal.ZonedDateTime,);
    assertEquals(entry.date.timeZoneId, "UTC",);
    assertEquals(entry.date.toInstant(), date.toInstant(),);
  });

  it("uses Temporal half-open [start, end) task windows", () => {
    const project = createTestProject(1,);
    const task = new Task(project, "t", "T", null,);
    new JournalEntry(project.journal, legacy("2026-01-01",), "before", task,);
    new JournalEntry(project.journal, legacy("2026-01-02",), "start", task,);
    new JournalEntry(project.journal, legacy("2026-01-03",), "end", task,);

    const entries = project.journal.entriesByTask(
      task,
      utc("2026-01-02",),
      utc("2026-01-03",),
    );

    assertEquals(entries.toArray().map((entry,) => entry.headline), [
      "start",
    ],);
  });

  it("sorts and selects the last entry group by instant", () => {
    const project = createTestProject(1,);
    project.set("timezone", "America/New_York",);
    const journal = project.journal;
    new JournalEntry(journal, legacy("2026-01-01",), "old", null,);
    new JournalEntry(journal, legacy("2026-01-02",), "same-a", null,);
    new JournalEntry(journal, legacy("2026-01-02",), "same-b", null,);
    new JournalEntry(journal, legacy("2026-01-04",), "future", null,);
    const cutoff = temporal.ZonedDateTime.from(
      "2026-01-02T19:00:00Z[UTC]",
    );

    const entries = journal.entryList.last(cutoff,);

    assertEquals(entries.toArray().map((entry,) => entry.headline), [
      "same-a",
      "same-b",
    ],);
  });

  it("preserves date formatting in a non-UTC project timezone", () => {
    const project = createTestProject(1,);
    project.set("timezone", "America/New_York",);
    const instant = temporal.Instant.from("2026-01-01T02:00:00Z",);
    const date = { toInstant: () => instant, };
    const entry = new JournalEntry(project.journal, date, "formatted", null,);

    const markup = entry.frameMarkup({
      project,
      timeFormat: "%Y-%m-%d",
      journalAttributes: ["date",],
    },);

    assertEquals(markup.includes("on 2025-12-31",), true, markup,);
  });

  it("adapts canonical query windows without converting them", () => {
    const project = createTestProject(1,);
    project.set("timezone", "America/New_York",);
    const start = utc("2026-01-01",);
    const end = utc("2026-01-02",);
    const query = new Query({ project, start, end, timeFormat: "%Y-%m-%d", },);

    const adapted = legacyJournalQuery(query,);

    assertInstanceOf(adapted.start, temporal.ZonedDateTime,);
    assertInstanceOf(adapted.end, temporal.ZonedDateTime,);
    assertEquals(adapted.start?.timeZoneId, "America/New_York",);
    assertEquals(adapted.end?.timeZoneId, "America/New_York",);
    assertEquals(adapted.start?.toInstant(), start.toInstant(),);
    assertEquals(adapted.end?.toInstant(), end.toInstant(),);
    assertEquals(adapted.timeFormat, "%Y-%m-%d",);
  });

  it("publishes canonical Temporal journal types", () => {
    assertType<IsExact<JournalEntry["date"], ZonedDateTime>>(true,);
    assertType<
      IsExact<JournalQueryLike["start"], ZonedDateTime | null | undefined>
    >(true,);
    assertType<
      IsExact<JournalQueryLike["end"], ZonedDateTime | null | undefined>
    >(true,);
    assertType<
      IsExact<
        Journal["entriesByTask"],
        (
          task: Parameters<Journal["entriesByTask"]>[0],
          startDate?: ZonedDateTime | null,
          endDate?: ZonedDateTime | null,
          logExp?: unknown,
          resource?: Parameters<Journal["entriesByTask"]>[4],
          alertLevel?: number | null,
        ) => ReturnType<Journal["entriesByTask"]>
      >
    >(true,);
  });
});
