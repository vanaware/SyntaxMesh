import { TjArgumentError, } from "../model/errors.ts";
import { Scoreboard, } from "../time/scoreboard.ts";
import { TimeInterval, } from "../time/time-interval.ts";
import { type Instant, type PlainTime, temporal, } from "../time/temporal.ts";

const NANOSECONDS_PER_SECOND = 1_000_000_000n;
const NANOSECONDS_PER_HOUR = 3_600n * NANOSECONDS_PER_SECOND;
const NANOSECONDS_PER_MILLISECOND = 1_000_000n;
const MS_PER_DAY = 86_400_000;
const END_OF_DAY = temporal.PlainTime.from("23:59:59.999999999",);

function isEndOfDay(time: PlainTime,): boolean {
  return temporal.PlainTime.compare(time, END_OF_DAY,) === 0;
}

function plainTimeNanoseconds(time: PlainTime,): bigint {
  if (isEndOfDay(time,)) return 86_400n * NANOSECONDS_PER_SECOND;
  return (
    (BigInt(time.hour,) * 3_600n + BigInt(time.minute,) * 60n +
        BigInt(time.second,)) * NANOSECONDS_PER_SECOND +
    BigInt(time.millisecond,) * 1_000_000n +
    BigInt(time.microsecond,) * 1_000n + BigInt(time.nanosecond,)
  );
}

/**
 * Weekly working hours of a resource or of the project.
 *
 * Port of `WorkingHours.rb`. Holds one list of intervals per weekday (index 0 =
 * Sunday .. 6 = Saturday), each interval expressed as local `PlainTime` values,
 * plus the slot grid used to materialise those intervals into a boolean
 * `Scoreboard`. The scoreboard is built lazily and invalidated whenever the
 * hours or the time zone change.
 */
export class WorkingHours {
  /**
   * Working intervals per weekday as local half-open time ranges.
   * Index 0 is Sunday; an empty array means the day is off.
   */
  readonly days: Array<Array<[PlainTime, PlainTime,]>>;
  /** First moment covered by the generated scoreboard. */
  readonly startDate: Instant;
  /** Last moment covered by the generated scoreboard. */
  readonly endDate: Instant;
  /** Length of one scoreboard slot, in seconds. */
  readonly slotDuration: number;
  /** Time zone used to map absolute instants to weekdays, or `null` for UTC. */
  private _timezone: string | null;
  /** Cached on-shift scoreboard, or `null` when it must be regenerated. */
  scoreboard: Scoreboard<boolean> | null;
  /**
   * Cached `weeklyWorkingHours()` result, or `null` when it must be recomputed.
   *
   * Reports and query scaling call `weeklyWorkingDays()` (→ this method) once
   * per rendered row; the sum only depends on `days`, so it is memoized and
   * invalidated in `setWorkingHours`, the single runtime mutator of `days`.
   */
  #weeklyHoursCache: number | null = null;

  /**
   * Time zone used to resolve weekdays.
   *
   * @returns The IANA zone name, or `null` for UTC.
   */
  get timezone(): string | null {
    return this._timezone;
  }

  /**
   * Changes the time zone, invalidating the cached scoreboard.
   *
   * @param zone IANA zone name.
   */
  set timezone(zone: string,) {
    this.scoreboard = null;
    this._timezone = zone;
  }

  /**
   * Creates working hours from a copy of another instance, or from scratch.
   *
   * @param arg1 Source `WorkingHours` to copy, or the slot duration in seconds.
   * @param startDate First moment covered by the scoreboard.
   * @param endDate Last moment covered by the scoreboard.
   * @param timeZone IANA zone name used to resolve weekdays.
   * @throws TjArgumentError When `arg1` is a duration and the dates are missing.
   */
  constructor(
    arg1?: WorkingHours | number,
    startDate?: Instant,
    endDate?: Instant,
    timeZone?: string,
  ) {
    // @days initialized with 7 empty arrays (default: Sat/Sun off)
    // RUBY-COMPAT-FIX (task 5.12.R.1): the original Ruby implementation
    // uses a shared empty array reference across all 7 days, causing
    // Category A bug where modifying one day affects all days.
    // This is always fixed regardless of compat.keepRubyBugs.
    this.days = Array.from(
      { length: 7, },
      (): Array<[PlainTime, PlainTime,]> => [],
    );
    this.scoreboard = null;

    if (arg1 instanceof WorkingHours) {
      // Copy constructor: deep copy days, share scoreboard (copy-on-write)
      const wh = arg1;
      this._timezone = wh.timezone;
      for (let day = 0; day < 7; day++) {
        const hours: Array<[PlainTime, PlainTime,]> = [];
        for (const hrs of wh.days[day] || []) {
          hours.push([hrs[0], hrs[1],],);
        }
        this.setWorkingHours(day, hours,);
      }
      this.startDate = wh.startDate;
      this.endDate = wh.endDate;
      this.slotDuration = wh.slotDuration;
      // Trigger scoreboard creation on the source so we can share it
      wh.onShift(0,);
      this.scoreboard = wh.scoreboard;
    } else {
      const slotDuration = arg1;
      if (
        slotDuration === undefined || startDate === undefined ||
        endDate === undefined
      ) {
        throw new TjArgumentError(
          "You must supply values for slotDuration, start and end dates",
        );
      }
      if (!(startDate instanceof temporal.Instant)) {
        throw new TjArgumentError(
          `startDate must be an Instant, not a ${typeof startDate}`,
        );
      }
      if (!(endDate instanceof temporal.Instant)) {
        throw new TjArgumentError(
          `endDate must be an Instant, not a ${typeof endDate}`,
        );
      }
      this.startDate = startDate;
      this.endDate = endDate;
      this.slotDuration = slotDuration;
      this._timezone = timeZone ?? null;
      // Default working hours: Monday to Friday 9am - 5pm
      const start = temporal.PlainTime.from("09:00",);
      const end = temporal.PlainTime.from("17:00",);
      for (let day = 1; day <= 5; day++) {
        this.days[day] = [[start, end,],];
      }
    }
  }

  /**
   * Creates an independent copy of these working hours.
   *
   * @returns A new instance sharing no mutable state.
   */
  deepClone(): WorkingHours {
    return new WorkingHours(this,);
  }

  /**
   * Replaces the working intervals of one weekday.
   *
   * @param dayOfWeek Weekday index (0 = Sunday .. 6 = Saturday).
   * @param intervals Local `PlainTime` intervals, each `[from, to)`.
   * @throws TjArgumentError When the weekday is out of range, an interval is not
   * a `PlainTime` range or an interval is empty or inverted.
   */
  setWorkingHours(
    dayOfWeek: number,
    intervals: Array<[PlainTime, PlainTime,]>,
  ): void {
    // Changing working hours requires scoreboard regeneration
    this.scoreboard = null;
    this.#weeklyHoursCache = null;

    if (dayOfWeek < 0 || dayOfWeek > 6) {
      throw new TjArgumentError(`dayOfWeek out of range: ${dayOfWeek}`,);
    }
    for (const iv of intervals) {
      if (
        !Array.isArray(iv,) || !(iv[0] instanceof temporal.PlainTime) ||
        !(iv[1] instanceof temporal.PlainTime)
      ) {
        throw new TjArgumentError(
          "Time interval values must be PlainTime instances",
        );
      }
      if (temporal.PlainTime.compare(iv[0], iv[1],) >= 0) {
        throw new TjArgumentError(
          "Interval end time must be larger than start time",
        );
      }
    }
    this.days[dayOfWeek] = intervals;
  }

  /**
   * Reads the working intervals of one weekday.
   *
   * @param dayOfWeek Weekday index (0 = Sunday .. 6 = Saturday).
   * @returns The local `PlainTime` intervals; empty when the day is off.
   */
  getWorkingHours(dayOfWeek: number,): Array<[PlainTime, PlainTime,]> {
    return this.days[dayOfWeek] || [];
  }

  /**
   * Tells whether a moment falls inside the working hours.
   *
   * @param arg Instant to test, or a scoreboard slot index.
   * @returns `true` when the moment is on shift.
   */
  onShift(arg: Instant | number,): boolean {
    this.initScoreboard();
    if (arg instanceof temporal.Instant) {
      return this.scoreboard!.getByDate(arg,);
    }
    if (typeof arg === "number") {
      return this.scoreboard!.get(arg,);
    }
    throw new TjArgumentError(
      `arg must be an Instant or a scoreboard slot index, not a ${typeof arg}`,
    );
  }

  /**
   * Tells whether an interval is entirely outside the working hours.
   *
   * @param interval Interval to test.
   * @returns `true` when no slot of the interval is on shift.
   */
  timeOff(interval: TimeInterval,): boolean {
    this.initScoreboard();
    const startIdx = this.scoreboard!.dateToIdx(interval.start,);
    const endIdx = this.scoreboard!.dateToIdx(interval.end,);
    for (let i = startIdx; i < endIdx; i++) {
      if (this.scoreboard!.get(i,)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Sums the working hours of a whole week.
   *
   * @returns The total number of working hours per week.
   */
  weeklyWorkingHours(): number {
    if (this.#weeklyHoursCache !== null) {
      return this.#weeklyHoursCache;
    }
    let nanoseconds = 0n;
    for (const day of this.days) {
      for (const [from, to,] of day) {
        nanoseconds += plainTimeNanoseconds(to,) - plainTimeNanoseconds(from,);
      }
    }
    const hours = Number(nanoseconds,) / Number(NANOSECONDS_PER_HOUR,);
    this.#weeklyHoursCache = hours;
    return hours;
  }

  /**
   * Renders the weekly hours as one line per weekday.
   *
   * @returns A human-readable summary (`"Mon: 9:00 - 17:00"`, ...).
   */
  to_s(): string {
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat",];
    let str = "";
    for (let day = 0; day < 7; day++) {
      str += `${dayNames[day]}: `;
      const dayHours = this.days[day] || [];
      if (dayHours.length === 0) {
        str += "off";
        if (day < 6) str += "\n";
        continue;
      }
      let first = true;
      for (const iv of dayHours) {
        if (first) {
          first = false;
        } else {
          str += ", ";
        }
        str += `${this.timeToS(iv[0],)} - ${this.timeToS(iv[1],)}`;
      }
      if (day < 6) str += "\n";
    }
    return str;
  }

  /**
   * Compares these working hours with another instance.
   *
   * @param other Instance to compare against.
   * @returns `true` when the time zone, the grid and every weekday match.
   */
  equals(other: WorkingHours,): boolean {
    if (
      other === null || this.timezone !== other.timezone ||
      this.startDate.epochNanoseconds !== other.startDate.epochNanoseconds ||
      this.endDate.epochNanoseconds !== other.endDate.epochNanoseconds ||
      this.slotDuration !== other.slotDuration
    ) {
      return false;
    }
    for (let d = 0; d < 7; d++) {
      const thisDay = this.days[d] || [];
      const otherDay = other.days[d] || [];
      if (thisDay.length !== otherDay.length) return false;
      for (let i = 0; i < thisDay.length; i++) {
        if (
          temporal.PlainTime.compare(thisDay[i]![0], otherDay[i]![0],) !== 0 ||
          temporal.PlainTime.compare(thisDay[i]![1], otherDay[i]![1],) !== 0
        ) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Formats a local time using the legacy debug representation.
   *
   * @param t Local time to format.
   * @returns The formatted time; `"24:00"` for the end-of-day boundary.
   */
  private timeToS(t: PlainTime,): string {
    if (isEndOfDay(t,)) return "24:00";
    const secondsIntoHour = Number(
      plainTimeNanoseconds(t,) % NANOSECONDS_PER_HOUR,
    ) / Number(NANOSECONDS_PER_SECOND,);
    return `${t.hour}:${secondsIntoHour}`;
  }

  /**
   * Prepares integer-arithmetic inputs for the on-shift fast path, or returns
   * `null` when the exact Temporal path must be used.
   *
   * The fast path is valid only for a UTC board (time zone `null`/`"UTC"`) whose
   * start lands on a whole millisecond. There every slot instant is a whole
   * number of milliseconds (`start + idx * slotDuration`), so its weekday and
   * time-of-day derive exactly from epoch-millisecond arithmetic and reproduce
   * `toZonedDateTimeISO("UTC")` field-for-field with zero Temporal allocation
   * per slot. Named zones (a DST shift moves the local day) and sub-millisecond
   * grids fall back to the Temporal loop so behaviour stays byte-identical.
   *
   * @param tz Effective IANA zone, already defaulted to `"UTC"` when unset.
   * @returns The fast-path grid inputs, or `null` to use the Temporal path.
   */
  private buildFastPathBounds(
    tz: string,
  ): {
    startMs: number;
    slotMs: number;
    bounds: Array<Array<[bigint, bigint,]>>;
  } | null {
    if (tz !== "UTC") {
      return null;
    }
    if (this.startDate.epochNanoseconds % NANOSECONDS_PER_MILLISECOND !== 0n) {
      return null;
    }
    const bounds: Array<Array<[bigint, bigint,]>> = [];
    for (let day = 0; day < 7; day++) {
      const hours = this.days[day] || [];
      bounds.push(
        hours.map((iv,) => [
          plainTimeNanoseconds(iv[0],),
          plainTimeNanoseconds(iv[1],),
        ]),
      );
    }
    return {
      startMs: this.startDate.epochMilliseconds,
      slotMs: this.slotDuration * 1000,
      bounds,
    };
  }

  /**
   * Builds the on-shift scoreboard when it is missing.
   *
   * Weekday and second-of-day are resolved in the explicit time zone configured
   * on this instance. For a whole-millisecond UTC board this uses an integer
   * epoch-millisecond fast path (`buildFastPathBounds`) instead of a
   * `toZonedDateTimeISO` construction per slot; every other board keeps the
   * exact Temporal path.
   */
  private initScoreboard(): void {
    if (this.scoreboard) {
      return;
    }

    const tz = this.timezone ?? "UTC";
    const fast = this.buildFastPathBounds(tz,);
    if (!fast) {
      try {
        temporal.Instant.fromEpochMilliseconds(0,).toZonedDateTimeISO(tz,);
      } catch (_error) {
        throw new TjArgumentError(`Illegal time zone ${tz}`,);
      }
    }
    this.scoreboard = new Scoreboard<boolean>(
      this.startDate,
      this.endDate,
      this.slotDuration,
      false,
    );

    if (fast) {
      let slotIdx = 0;
      this.scoreboard.collect!((): boolean => {
        const epochMs = fast.startMs + slotIdx++ * fast.slotMs;
        let msOfDay = epochMs % MS_PER_DAY;
        if (msOfDay < 0) {
          msOfDay += MS_PER_DAY;
        }
        const dayNumber = Math.floor(epochMs / MS_PER_DAY,);
        const weekday = ((dayNumber + 4) % 7 + 7) % 7;
        const time = BigInt(msOfDay,) * NANOSECONDS_PER_MILLISECOND;
        let result = false;
        for (const [from, to,] of fast.bounds[weekday] || []) {
          if (from <= time && time < to) {
            result = true;
            break;
          }
        }
        return result;
      },);
      return;
    }

    let slotIdx = 0;
    this.scoreboard.collect!((slot: boolean,) => {
      const date = this.scoreboard!.idxToDate(slotIdx++,);
      const local = date.toZonedDateTimeISO(tz,);
      const weekday = local.dayOfWeek % 7;
      const time = local.toPlainTime();

      let result = false;
      const dayHours = this.days[weekday] || [];
      for (const iv of dayHours) {
        if (
          temporal.PlainTime.compare(iv[0], time,) <= 0 &&
          temporal.PlainTime.compare(time, iv[1],) < 0
        ) {
          result = true;
          break;
        }
      }
      return result;
    },);
  }
}
