import { TjArgumentError, } from "../model/errors.ts";
import { IntervalList, } from "./interval-list.ts";
import { TimeInterval, } from "./time-interval.ts";
import { type Instant, temporal, } from "./temporal.ts";
import { compat, } from "../compat.ts";

/**
 * Scoreboard — array of slots over a time range, one slot per `resolution`
 * seconds, used by the scheduler and the reports for per-slot bookkeeping.
 *
 * Port of `Scoreboard.rb`.
 */
export class Scoreboard<T,> {
  /** First date covered by the board. */
  readonly startDate: Instant;
  /** Last date covered by the board. */
  readonly endDate: Instant;
  /** Length of one slot, in seconds. */
  readonly resolution: number;
  /** Number of slots in the board. */
  readonly size: number;
  readonly #slotNanoseconds: bigint;
  /**
   * Epoch-millisecond cache of the board bounds and slot length. The scheduler
   * converts between slot indices and dates millions of times per run; deriving
   * each date through `Instant.add({ seconds })` (Duration allocation) and each
   * index through `BigInt` nanosecond division measurably dominated the
   * post-Temporal schedule benchmark. Because a scoreboard spans whole-second
   * `Instant`s (TJP dates and `now` never carry sub-millisecond precision) and
   * `resolution` is a positive integer, the millisecond arithmetic below is
   * exact and equivalent to the nanosecond form.
   */
  readonly #startMs: number;
  readonly #endMs: number;
  readonly #slotMs: number;
  /**
   * True when both board bounds land on whole milliseconds. Every real board is
   * built from TJP dates and `now`, which never carry sub-millisecond
   * nanoseconds, so the millisecond fast path below is exact. When a board does
   * carry sub-millisecond precision the exact `add`/`compare`/`BigInt` path is
   * used instead, preserving the nanosecond contract.
   */
  readonly #wholeMs: boolean;
  private sb: T[];

  /**
   * Creates a board covering `[startDate, endDate]`.
   *
   * @param startDate First date covered by the board.
   * @param endDate Last date covered by the board.
   * @param resolution Length of one slot, in seconds.
   * @param initVal Value used to fill every slot.
   * @throws TjArgumentError When an argument is of the wrong type or the range
   *   is empty.
   */
  constructor(
    startDate: Instant,
    endDate: Instant,
    resolution: number,
    initVal: T | null = null,
  ) {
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
    if (
      typeof resolution !== "number" || !Number.isInteger(resolution,) ||
      resolution <= 0
    ) {
      throw new TjArgumentError(
        `resolution must be a positive integer, not a ${typeof resolution}`,
      );
    }
    if (temporal.Instant.compare(endDate, startDate,) <= 0) {
      throw new TjArgumentError("endDate must be after startDate",);
    }

    this.startDate = startDate;
    this.endDate = endDate;
    this.resolution = resolution;
    this.#slotNanoseconds = BigInt(resolution,) * 1_000_000_000n;
    this.#startMs = startDate.epochMilliseconds;
    this.#endMs = endDate.epochMilliseconds;
    this.#slotMs = resolution * 1000;
    this.#wholeMs = (startDate.epochNanoseconds % 1_000_000n === 0n) &&
      (endDate.epochNanoseconds % 1_000_000n === 0n);
    const spanNanoseconds = endDate.epochNanoseconds -
      startDate.epochNanoseconds;
    this.size = Number(
      (spanNanoseconds + this.#slotNanoseconds - 1n) /
        this.#slotNanoseconds,
    ) + 1;
    this.sb = Array(this.size,).fill(initVal as T,);
  }

  /**
   * Resets every slot to `initVal`.
   *
   * @param initVal Value used to fill every slot.
   */
  clear(initVal: T | null = null,): void {
    this.sb = Array(this.size,).fill(initVal as T,);
  }

  /**
   * Converts a slot index to its date.
   *
   * Port note (RUBY-COMPAT-FIX): the Ruby version tests a misspelled `kdx`
   * instead of `idx`, so the negative-index guard never fires; here `idx` is
   * used.
   *
   * @param idx Slot index.
   * @param forceIntoProject Whether out-of-range indices are clamped instead of
   *   rejected.
   * @returns The date of the slot.
   * @throws TjArgumentError When the index is out of range and clamping is off.
   */
  idxToDate(idx: number, forceIntoProject: boolean = false,): Instant {
    if (forceIntoProject) {
      if (idx < 0) return this.startDate;
      if (idx >= this.size) return this.endDate;
    } else {
      if (idx < 0 || idx >= this.size) {
        throw new TjArgumentError(
          `Index ${idx} is out of scoreboard range (${this.size - 1})`,
        );
      }
    }
    if (this.#wholeMs) {
      return temporal.Instant.fromEpochMilliseconds(
        this.#startMs + idx * this.#slotMs,
      );
    }
    return this.startDate.add({ seconds: idx * this.resolution, },);
  }

  /**
   * Converts a date to its slot index.
   *
   * @param date Date to locate.
   * @param forceIntoProject Whether out-of-range dates are clamped instead of
   *   rejected.
   * @returns The index of the slot that holds the date.
   * @throws TjArgumentError When the date is out of range and clamping is off.
   */
  dateToIdx(date: Instant, forceIntoProject: boolean = true,): number {
    if (!(date instanceof temporal.Instant)) {
      throw new TjArgumentError(
        `date must be an Instant, not a ${typeof date}`,
      );
    }
    if (this.#wholeMs) {
      const dateMs = date.epochMilliseconds;
      const beforeStart = dateMs < this.#startMs;
      const afterEnd = dateMs > this.#endMs;
      if (forceIntoProject) {
        if (beforeStart) return 0;
        if (afterEnd) return this.size - 1;
      } else if (beforeStart || afterEnd) {
        throw new TjArgumentError(
          `Date ${date.toString()} is out of project time range (${this.startDate.toString()} - ${this.endDate.toString()})`,
        );
      }
      return Math.floor((dateMs - this.#startMs) / this.#slotMs,);
    }

    const beforeStart = temporal.Instant.compare(date, this.startDate,) < 0;
    const afterEnd = temporal.Instant.compare(date, this.endDate,) > 0;
    if (forceIntoProject) {
      if (beforeStart) return 0;
      if (afterEnd) return this.size - 1;
    } else if (beforeStart || afterEnd) {
      throw new TjArgumentError(
        `Date ${date.toString()} is out of project time range (${this.startDate.toString()} - ${this.endDate.toString()})`,
      );
    }

    return Number(
      (date.epochNanoseconds - this.startDate.epochNanoseconds) /
        this.#slotNanoseconds,
    );
  }

  /**
   * Reads a slot.
   *
   * @param idx Slot index.
   * @returns The value of the slot.
   */
  get(idx: number,): T {
    return this.sb[idx]!;
  }

  /**
   * Writes a slot.
   *
   * @param idx Slot index.
   * @param value Value to store.
   */
  set(idx: number, value: T,): void {
    this.sb[idx] = value;
  }

  /**
   * Reads the slot that holds a date.
   *
   * @param date Date to locate.
   * @returns The value of the slot.
   */
  getByDate(date: Instant,): T {
    return this.sb[this.dateToIdx(date,)]!;
  }

  /**
   * Writes the slot that holds a date.
   *
   * @param date Date to locate.
   * @param value Value to store.
   */
  setByDate(date: Instant, value: T,): void {
    this.sb[this.dateToIdx(date,)] = value;
  }

  /**
   * Iterates the slot values.
   *
   * @param startIdx First slot, inclusive.
   * @param endIdx Slot after the last one, exclusive.
   * @yields The value of each slot in the range.
   */
  *each(
    startIdx: number = 0,
    endIdx: number = this.size,
  ): Generator<T, void, unknown> {
    if (startIdx !== 0 || endIdx !== this.size) {
      for (let i = startIdx; i < endIdx; i++) {
        yield this.sb[i]!;
      }
    } else {
      for (const entry of this.sb) {
        yield entry!;
      }
    }
  }

  /**
   * Iterates the slot indices.
   *
   * @yields Every valid slot index, in order.
   */
  *each_index(): Generator<number, void, unknown> {
    for (let i = 0; i < this.size; i++) {
      yield i;
    }
  }

  /**
   * Replaces every slot with the result of `transform`.
   *
   * @param transform Function applied to each slot value.
   */
  collect(transform: (value: T,) => T,): void {
    for (let i = 0; i < this.sb.length; i++) {
      this.sb[i] = transform(this.sb[i]!,);
    }
  }

  /**
   * Collects the runs of slots inside `iv` that satisfy `predicate` and last at
   * least `minDuration`.
   *
   * @param iv Interval that bounds the scan.
   * @param minDuration Minimum length of a run, in seconds.
   * @param predicate Test applied to every slot value.
   * @returns The list of intervals found.
   */
  collectIntervals(
    iv: TimeInterval,
    minDuration: number,
    predicate: (value: T,) => boolean,
  ): IntervalList<TimeInterval> {
    // RUBY-COMPAT-FIX (task 5.11.R.3): the original Ruby implementation
    // does not guard the sentinel slot-zero logic with compat.keepRubyBugs.
    // This is a Category B bug — guarded by the compat.keepRubyBugs flag.
    if (!compat.keepRubyBugs) {
      // RUBY-COMPAT-FIX (phase 15.12): `Scoreboard.rb:125-126` calls
      // `dateToIdx(iv.start)` with the default `forceIntoProject = true`, i.e.
      // it **clamps** instead of throwing. The Gantt chart period usually
      // starts before the project (scale alignment), so throwing here broke
      // any report with a `chart` column.
      let startIdx = this.dateToIdx(iv.start,);
      let endIdx = this.dateToIdx(iv.end,);

      const minSlots = Math.ceil(minDuration / this.resolution,);

      startIdx -= minSlots;
      startIdx = startIdx < 0 ? 0 : startIdx;
      endIdx += minSlots;
      endIdx = endIdx > this.size - 1 ? this.size - 1 : endIdx;

      const intervals = new IntervalList<TimeInterval>();

      let duration = 0;
      let start = 0;

      let idx = startIdx;
      while (idx <= endIdx) {
        if (predicate(this.sb[idx]!,) && idx < endIdx) {
          if (start === 0) start = idx;
          duration++;
        } else {
          if (duration > 0) {
            if (duration >= minSlots) {
              const s = start < startIdx ? startIdx : start;
              const e = idx > endIdx ? endIdx : idx;
              intervals.push(
                new TimeInterval(this.idxToDate(s,), this.idxToDate(e,),),
              );
            }
            duration = 0;
            start = 0;
          }
        }
        idx++;
      }

      return intervals;
    }

    // Original implementation with the sentinel slot-zero guard
    let startIdx = this.dateToIdx(iv.start,);
    let endIdx = this.dateToIdx(iv.end,);

    const minSlots = Math.ceil(minDuration / this.resolution,);

    startIdx -= minSlots;
    startIdx = startIdx < 0 ? 0 : startIdx;
    endIdx += minSlots;
    endIdx = endIdx > this.size - 1 ? this.size - 1 : endIdx;

    const intervals = new IntervalList<TimeInterval>();

    let duration = 0;
    let start = 0;

    let idx = startIdx;
    while (idx <= endIdx) {
      if (predicate(this.sb[idx]!,) && idx < endIdx) {
        if (start === 0) start = idx;
        duration++;
      } else {
        if (duration > 0) {
          if (duration >= minSlots) {
            const s = start < startIdx ? startIdx : start;
            const e = idx > endIdx ? endIdx : idx;
            intervals.push(
              new TimeInterval(this.idxToDate(s,), this.idxToDate(e,),),
            );
          }
          duration = 0;
          start = 0;
        }
      }
      idx++;
    }

    return intervals;
  }

  /**
   * Dumps the board as `date: value` lines.
   *
   * @returns One line per slot.
   */
  inspect(): string {
    let s = "";
    for (let i = 0; i < this.sb.length; i++) {
      s += `${this.idxToDate(i,)}: ${this.sb[i]}\n`;
    }
    return s;
  }
}
