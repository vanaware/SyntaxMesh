import { TjArgumentError, } from "../model/errors.ts";
import { Interval, } from "./interval.ts";
import { type Instant, temporal, } from "./temporal.ts";
import { formatInstantUtcCompatibility, } from "./timezone.ts";

/**
 * ScoreboardInterval — interval expressed as slot indices over a scoreboard
 * that starts at `sbStart` and uses slots of `slotDuration` seconds.
 *
 * Port of `ScoreboardInterval.rb`. `start` and `end` are indices; the setters
 * accept an `Instant` as well and convert it to the matching index.
 */
export class ScoreboardInterval extends Interval<number> {
  /** Date of slot 0. */
  readonly sbStart: Instant;
  /** Length of one slot, in seconds. */
  readonly slotDuration: number;
  readonly #slotNanoseconds: bigint;

  /**
   * Creates the interval from another one, a start, or a start and an end.
   *
   * Accepted argument lists: `(other)`, `(sbStart, slotDuration, start)` and
   * `(sbStart, slotDuration, start, end)`; `start` and `end` may be slot
   * indices or `Instant` values.
   *
   * @param args Arguments as described above.
   * @throws TjArgumentError When the arguments do not match those forms.
   */
  constructor(...args: unknown[]) {
    // super() is called with defaults first to satisfy the constructor-super
    // lint rule; the real values are assigned in the branches below.
    super(0, 0,);

    if (args.length === 1) {
      const arg = args[0];
      if (arg instanceof ScoreboardInterval) {
        this._start = arg.start;
        this._end = arg.end;
        this.sbStart = arg.sbStart;
        this.slotDuration = arg.slotDuration;
        this.#slotNanoseconds = arg.#slotNanoseconds;
      } else {
        throw new TjArgumentError(`Illegal argument 1: ${typeof arg}`,);
      }
    } else if (args.length === 3 || args.length === 4) {
      const sbStart = args[0];
      const slotDuration = args[1];
      if (!(sbStart instanceof temporal.Instant)) {
        throw new TjArgumentError(
          `sbStart must be an Instant, not a ${typeof sbStart}`,
        );
      }
      if (
        typeof slotDuration !== "number" || !Number.isInteger(slotDuration,)
      ) {
        throw new TjArgumentError(
          `slotDuration must be an integer, not a ${typeof slotDuration}`,
        );
      }

      this.sbStart = sbStart;
      this.slotDuration = slotDuration;
      this.#slotNanoseconds = BigInt(slotDuration,) * 1_000_000_000n;
      this._start = this.toIndex(args[2], "start",);
      this._end = args.length === 3
        ? this._start
        : this.toIndex(args[3], "end",);
    } else {
      throw new TjArgumentError(`Too many arguments: ${args.length}`,);
    }
  }

  /**
   * Start of the interval, as a slot index.
   *
   * @returns The start index.
   */
  override get start(): number {
    return this._start;
  }

  /**
   * Sets the start from a slot index or a date.
   *
   * @param value Start index, or the date that maps to it.
   */
  // @ts-expect-error: setter widens base type number to number | Instant (required by spec 25.3.5)
  set start(value: number | Instant,) {
    this._start = this.toIndex(value, "start",);
  }

  /**
   * End of the interval, as a slot index.
   *
   * @returns The end index.
   */
  override get end(): number {
    return this._end;
  }

  /**
   * Sets the end from a slot index or a date.
   *
   * @param value End index, or the date that maps to it.
   */
  // @ts-expect-error: setter widens base type number to number | Instant (required by spec 25.3.5)
  set end(value: number | Instant,) {
    this._end = this.toIndex(value, "end",);
  }

  /**
   * Date of the start slot.
   *
   * @returns The start date.
   */
  startDate(): Instant {
    return this.indexToDate(this.start,);
  }

  /**
   * Date of the end slot.
   *
   * @returns The end date.
   */
  endDate(): Instant {
    return this.indexToDate(this.end,);
  }

  /**
   * Length of the interval.
   *
   * @returns The duration in seconds.
   */
  duration(): number {
    return (this.end - this.start) * this.slotDuration;
  }

  /**
   * Slot index of a date.
   *
   * @param date Date to locate.
   * @returns The matching slot index.
   */
  dateToIndex(date: Instant,): number {
    if (!(date instanceof temporal.Instant)) {
      throw new TjArgumentError(
        `date must be an Instant, not a ${typeof date}`,
      );
    }
    return Number(
      (date.epochNanoseconds - this.sbStart.epochNanoseconds) /
        this.#slotNanoseconds,
    );
  }

  /**
   * Date of a slot index.
   *
   * @param idx Slot index.
   * @returns The matching date.
   */
  indexToDate(idx: number,): Instant {
    const epochNanoseconds = this.sbStart.epochNanoseconds +
      BigInt(idx,) * this.#slotNanoseconds;
    const epochMilliseconds = epochNanoseconds / 1_000_000n;
    const nanosecondRemainder = epochNanoseconds % 1_000_000n;
    return temporal.Instant.fromEpochMilliseconds(Number(epochMilliseconds,),)
      .add({ nanoseconds: Number(nanosecondRemainder,), },);
  }

  /**
   * Renders the interval as `start - end`.
   *
   * @returns The textual range of dates.
   */
  to_s(): string {
    return `${
      formatInstantUtcCompatibility(this.indexToDate(this.start,),)
    } - ${formatInstantUtcCompatibility(this.indexToDate(this.end,),)}`;
  }

  /** Converts a supported endpoint to its exact slot index. */
  private toIndex(value: unknown, name: "start" | "end",): number {
    if (value instanceof temporal.Instant) {
      return this.dateToIndex(value,);
    }
    if (typeof value === "number" && Number.isInteger(value,)) {
      return value;
    }
    throw new TjArgumentError(
      `${name} must be an integer or Instant, not a ${typeof value}`,
    );
  }
}
