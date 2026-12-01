import {
  type Duration,
  type Instant,
  temporal,
} from "../../src/time/temporal.ts";

function toInstant(value: string | Instant,): Instant {
  return typeof value === "string" ? temporal.Instant.from(value,) : value;
}

/** Deterministic clock for tests that require an explicit current instant. */
export class TestClock {
  private current: Instant;

  constructor(initial: string | Instant,) {
    this.current = toInstant(initial,);
  }

  /** Clock function suitable for injection; never reads the host clock. */
  readonly now = (): Instant => this.current;

  /** Replaces the current instant with another explicit value. */
  set(initial: string | Instant,): void {
    this.current = toInstant(initial,);
  }

  /** Advances the clock by an exact Temporal duration. */
  advance(duration: Duration,): Instant {
    this.current = this.current.add(duration,);
    return this.current;
  }
}
