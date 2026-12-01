import { TjArgumentError, } from "../model/errors.ts";
import { Interval, } from "./interval.ts";
import { type Duration, type Instant, temporal, } from "./temporal.ts";
import { formatInstantUtcCompatibility, } from "./timezone.ts";

function intervalBounds(args: unknown[],): [Instant, Instant,] {
  if (args.length === 1) {
    const arg = args[0];
    if (arg instanceof TimeInterval) {
      return [arg.start, arg.end,];
    }
    if (arg instanceof temporal.Instant) {
      return [arg, arg,];
    }
    throw new TjArgumentError(`Illegal argument 1: ${typeof arg}`,);
  }
  if (args.length === 2) {
    const start = args[0];
    const end = args[1];
    if (!(start instanceof temporal.Instant)) {
      throw new TjArgumentError(
        `Interval start must be a date, not a ${typeof start}`,
      );
    }
    if (!(end instanceof temporal.Instant)) {
      throw new TjArgumentError(
        `Interval end must be a date, not a ${typeof end}`,
      );
    }
    return [start, end,];
  }
  throw new TjArgumentError(`Too many arguments: ${args.length}`,);
}

/**
 * TimeInterval — half-open interval between two `Instant` values.
 *
 * Port of `TimeInterval.rb`. A single instant degenerates into an interval that
 * starts and ends at that instant.
 */
export class TimeInterval extends Interval<Instant> {
  /**
   * Creates the interval from another interval or from one or two instants.
   *
   * @param args `(other)`, `(instant)` or `(start, end)`.
   * @throws TjArgumentError When the arguments do not match those forms.
   */
  constructor(...args: unknown[]) {
    const [start, end,] = intervalBounds(args,);
    super(start, end,);
  }

  /**
   * Start of the interval.
   *
   * @returns The start instant.
   */
  override get start(): Instant {
    return this._start;
  }

  /**
   * Sets the start instant.
   *
   * @param value New start instant.
   */
  override set start(value: Instant,) {
    this._start = value;
  }

  /**
   * End of the interval.
   *
   * @returns The end instant.
   */
  override get end(): Instant {
    return this._end;
  }

  /**
   * Sets the end instant.
   *
   * @param value New end instant.
   */
  override set end(value: Instant,) {
    this._end = value;
  }

  /**
   * Length of the interval.
   *
   * @returns The exact duration between the bounds.
   */
  duration(): Duration {
    return this.start.until(this.end, { largestUnit: "hour", },);
  }

  /**
   * Renders the interval as `start - end`.
   *
   * @returns The textual range of dates.
   */
  to_s(): string {
    return `${formatInstantUtcCompatibility(this.start,)} - ${
      formatInstantUtcCompatibility(this.end,)
    }`;
  }

  /**
   * Builds a degenerate interval from a single instant.
   *
   * @param t The only instant of the interval.
   * @returns The degenerate interval.
   */
  static fromSingle(t: Instant,): TimeInterval {
    return new TimeInterval(t,);
  }

  /**
   * Builds a `TimeInterval` from any interval of `Instant` values.
   *
   * @param iv Interval to convert.
   * @returns The equivalent `TimeInterval`.
   */
  static fromInterval(iv: Interval<Instant>,): TimeInterval {
    return new TimeInterval(iv.start, iv.end,);
  }
}
