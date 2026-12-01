import { describe, it, } from "@std/testing/bdd";
import { assertEquals, } from "@std/assert";
import { Scoreboard, } from "../../src/time/scoreboard.ts";
import { type Instant, temporal, } from "../../src/time/temporal.ts";

/**
 * Performance-parity lock for the scoreboard slot<->date fast path.
 *
 * `Scoreboard.idxToDate`/`dateToIdx` were rewritten to derive dates from a
 * cached epoch-millisecond base (`Instant.fromEpochMilliseconds`) and to
 * resolve indices with `Number` division instead of `Instant.add({ seconds })`
 * (Duration allocation) and `BigInt` nanosecond division. These tests assert the
 * fast path is byte-identical to the reference nanosecond/Duration computation
 * it replaced, across several resolutions, a DST-crossing span and every
 * boundary index — so the scheduler's hottest conversion stays exact.
 */

function refIdxToDate(
  start: Instant,
  idx: number,
  resolution: number,
): string {
  return start.add({ seconds: idx * resolution, },).toString();
}

function refDateToIdx(
  date: Instant,
  start: Instant,
  end: Instant,
  resolution: number,
  size: number,
  forceIntoProject: boolean,
): number {
  const slotNanoseconds = BigInt(resolution,) * 1_000_000_000n;
  const beforeStart = temporal.Instant.compare(date, start,) < 0;
  const afterEnd = temporal.Instant.compare(date, end,) > 0;
  if (forceIntoProject) {
    if (beforeStart) return 0;
    if (afterEnd) return size - 1;
  }
  return Number(
    (date.epochNanoseconds - start.epochNanoseconds) / slotNanoseconds,
  );
}

const CASES: Array<{
  name: string;
  start: string;
  end: string;
  resolution: number;
}> = [
  {
    name: "hourly, UTC",
    start: "2026-01-01T00:00:00Z",
    end: "2026-01-05T00:00:00Z",
    resolution: 3600,
  },
  {
    name: "minutely, DST-crossing New York",
    start: "2026-03-07T00:00:00Z",
    end: "2026-03-09T06:00:00Z",
    resolution: 60,
  },
  {
    name: "second resolution",
    start: "2026-06-01T00:00:00Z",
    end: "2026-06-01T00:02:00Z",
    resolution: 1,
  },
  {
    name: "daily, leap day",
    start: "2024-02-27T00:00:00Z",
    end: "2024-03-02T00:00:00Z",
    resolution: 86400,
  },
];

describe("Scoreboard slot<->date fast path parity", () => {
  for (const c of CASES) {
    it(`idxToDate equals reference add({seconds}) for every index (${c.name})`, () => {
      const start = temporal.Instant.from(c.start,);
      const end = temporal.Instant.from(c.end,);
      const sb = new Scoreboard<string>(start, end, c.resolution,);
      for (let idx = 0; idx < sb.size; idx++) {
        assertEquals(
          sb.idxToDate(idx,).toString(),
          refIdxToDate(start, idx, c.resolution,),
          `idx ${idx}`,
        );
      }
    });

    it(`dateToIdx equals reference BigInt division (${c.name})`, () => {
      const start = temporal.Instant.from(c.start,);
      const end = temporal.Instant.from(c.end,);
      const sb = new Scoreboard<string>(start, end, c.resolution,);
      // Probe every slot boundary plus a mid-slot offset for each index.
      for (let idx = 0; idx < sb.size; idx++) {
        const boundary = start.add({ seconds: idx * c.resolution, },);
        const mid = idx + 1 < sb.size
          ? boundary.add({ nanoseconds: 1, },)
          : boundary;
        for (const probe of [boundary, mid,]) {
          assertEquals(
            sb.dateToIdx(probe,),
            refDateToIdx(probe, start, end, c.resolution, sb.size, true,),
            `idx ${idx} probe ${probe.toString()}`,
          );
          assertEquals(
            sb.dateToIdx(probe, false,),
            refDateToIdx(probe, start, end, c.resolution, sb.size, false,),
            `idx ${idx} strict ${probe.toString()}`,
          );
        }
      }
    });

    it(`dateToIdx clamps out-of-range exactly like the reference (${c.name})`, () => {
      const start = temporal.Instant.from(c.start,);
      const end = temporal.Instant.from(c.end,);
      const sb = new Scoreboard<string>(start, end, c.resolution,);
      const before = start.subtract({ seconds: c.resolution, },);
      const after = end.add({ seconds: c.resolution, },);
      assertEquals(sb.dateToIdx(before,), 0,);
      assertEquals(sb.dateToIdx(after,), sb.size - 1,);
      assertEquals(
        sb.dateToIdx(before,),
        refDateToIdx(before, start, end, c.resolution, sb.size, true,),
      );
    });
  }
});
