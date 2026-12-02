import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertThrows, } from "@std/assert";
import { WorkingHours, } from "../../src/calendar/working-hours.ts";
import { Scoreboard, } from "../../src/time/scoreboard.ts";
import { TjArgumentError, } from "../../src/model/errors.ts";
import {
  type Instant,
  type PlainTime,
  temporal,
} from "../../src/time/temporal.ts";

/**
 * Parity lock for the `WorkingHours` on-shift scoreboard fast path.
 *
 * `initScoreboard` was rewritten to derive weekday and time-of-day for a
 * whole-millisecond UTC board with integer epoch-millisecond arithmetic instead
 * of a `toZonedDateTimeISO` construction per slot. These tests assert the
 * resulting boolean board is bit-for-bit identical to the reference Temporal
 * derivation (the original loop) across slot resolutions, non-standard grids, an
 * end-of-day interval, a non-midnight grid start, the Sunday (`index 0`)
 * boundary and both the named `"UTC"` and unset zones. Named zones and illegal
 * zones keep their exact behaviour.
 */

function instant(value: string,): Instant {
  return temporal.Instant.from(value,);
}

function pt(value: string,): PlainTime {
  return temporal.PlainTime.from(value,);
}

/** Seven entries, index 0 = Sunday; each a list of `[from, to)` local times. */
type DaySpec = Array<Array<[string, string,]>>;

const MON_FRI: DaySpec = [
  [],
  [["09:00", "17:00",],],
  [["09:00", "17:00",],],
  [["09:00", "17:00",],],
  [["09:00", "17:00",],],
  [["09:00", "17:00",],],
  [],
];

function toIntervals(
  spec: Array<[string, string,]>,
): Array<[PlainTime, PlainTime,]> {
  return spec.map(([a, b,],): [PlainTime, PlainTime,] => [pt(a,), pt(b,),]);
}

/** Reference board: the ORIGINAL per-slot Temporal derivation, verbatim. */
function referenceBoard(
  start: Instant,
  end: Instant,
  slot: number,
  zone: string,
  spec: DaySpec,
): boolean[] {
  const board = new Scoreboard<boolean>(start, end, slot, false,);
  const intervals = spec.map(toIntervals,);
  const out: boolean[] = [];
  for (let i = 0; i < board.size; i++) {
    const local = board.idxToDate(i,).toZonedDateTimeISO(zone,);
    const weekday = local.dayOfWeek % 7;
    const time = local.toPlainTime();
    let result = false;
    for (const iv of intervals[weekday]!) {
      if (
        temporal.PlainTime.compare(iv[0], time,) <= 0 &&
        temporal.PlainTime.compare(time, iv[1],) < 0
      ) {
        result = true;
        break;
      }
    }
    out.push(result,);
  }
  return out;
}

/** Builds a WorkingHours with `spec`/`zone` and returns its materialised board. */
function builtBoard(
  start: Instant,
  end: Instant,
  slot: number,
  zone: string | null,
  spec: DaySpec,
): boolean[] {
  const wh = new WorkingHours(slot, start, end, zone ?? undefined,);
  for (let d = 0; d < 7; d++) {
    wh.setWorkingHours(d, toIntervals(spec[d]!,),);
  }
  wh.onShift(0,); // triggers initScoreboard (fast path when UTC + whole-ms)
  const sb = wh.scoreboard!;
  const out: boolean[] = [];
  for (let i = 0; i < sb.size; i++) {
    out.push(sb.get(i,),);
  }
  return out;
}

const CASES: Array<{
  name: string;
  start: string;
  end: string;
  slot: number;
  zone: string | null;
  spec: DaySpec;
}> = [
  {
    name: "named UTC, hourly, default Mon-Fri (spans a Sunday)",
    start: "2026-01-01T00:00:00Z",
    end: "2026-01-11T00:00:00Z",
    slot: 3600,
    zone: "UTC",
    spec: MON_FRI,
  },
  {
    name: "unset zone (null) takes the fast path too",
    start: "2026-01-01T00:00:00Z",
    end: "2026-01-11T00:00:00Z",
    slot: 3600,
    zone: null,
    spec: MON_FRI,
  },
  {
    name: "quarter-hourly, non-midnight start 07:30 (day rollover among slots)",
    start: "2026-01-01T07:30:00Z",
    end: "2026-01-04T03:00:00Z",
    slot: 900,
    zone: "UTC",
    spec: MON_FRI,
  },
  {
    name: "daily grid aligned to 09:00 (weekday advances, hits Sunday)",
    start: "2026-01-01T09:00:00Z",
    end: "2026-01-10T09:00:00Z",
    slot: 86400,
    zone: "UTC",
    spec: MON_FRI,
  },
  {
    name: "end-of-day interval + split intervals + Sunday working",
    start: "2026-01-03T00:00:00Z",
    end: "2026-01-06T00:00:00Z",
    slot: 3600,
    zone: "UTC",
    spec: [
      [["00:00", "23:59:59.999999999",],], // Sunday all day (END_OF_DAY)
      [["08:00", "12:00",], ["13:00", "18:00",],], // Monday split
      [],
      [["00:00", "23:59:59.999999999",],],
      [],
      [],
      [["10:00", "23:59:59.999999999",],],
    ],
  },
  {
    name: "leap-day boundary (Feb 29) shifts dayNumber",
    start: "2024-02-27T00:00:00Z",
    end: "2024-03-02T00:00:00Z",
    slot: 3600,
    zone: "UTC",
    spec: MON_FRI,
  },
  {
    name: "named zone Europe/Berlin across spring-forward (fallback path)",
    start: "2026-03-27T00:00:00Z",
    end: "2026-03-31T00:00:00Z",
    slot: 3600,
    zone: "Europe/Berlin",
    spec: MON_FRI,
  },
  {
    name: "named zone America/New_York across fall-back (fallback path)",
    start: "2026-10-23T00:00:00Z",
    end: "2026-10-27T00:00:00Z",
    slot: 3600,
    zone: "America/New_York",
    spec: MON_FRI,
  },
];

describe("WorkingHours on-shift board fast-path parity", () => {
  for (const c of CASES) {
    it(`built board equals the Temporal reference (${c.name})`, () => {
      const start = instant(c.start,);
      const end = instant(c.end,);
      const zone = c.zone ?? "UTC";
      assertEquals(
        builtBoard(start, end, c.slot, c.zone, c.spec,),
        referenceBoard(start, end, c.slot, zone, c.spec,),
      );
    });
  }

  it("illegal named zone still throws before the board is usable", () => {
    const wh = new WorkingHours(
      3600,
      instant("2026-01-05T00:00:00Z",),
      instant("2026-01-05T02:00:00Z",),
      "Invalid/Zone",
    );
    assertThrows(
      () => wh.onShift(0,),
      TjArgumentError,
      "Illegal time zone Invalid/Zone",
    );
    // A failed init must not leave a usable board behind (re-throws, not silent).
    assertEquals(wh.scoreboard, null,);
  });
});
