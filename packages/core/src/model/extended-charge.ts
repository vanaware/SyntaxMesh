/**
 * Extended charge modifier — defines how a monetary amount is distributed over
 * time while a task runs.
 *
 * @see docs/syntaxmesh/fases/fase-8.1-nova-funcionalidade-custos.md
 * @see docs/syntaxmesh/fases/fase-10-complemento2.md (§3.1–§3.6)
 */
import { type Task, } from "./task.ts";
import { TimeInterval, } from "../time/time-interval.ts";
import {
  instantToZonedDateTime,
  type PlainDate,
  temporal,
  type ZonedDateTime,
} from "../time/temporal.ts";
import {
  countEligibleDays,
  distributeFractions,
  type DistributionContext,
  inLeaves,
  type PeriodModifier,
  perPeriod,
} from "../accounting/distribution.ts";

/** Distribution vocabulary of an extended charge. */
export type ExtendedChargeModifier =
  | "onstart"
  | "onend"
  | "perhour"
  | "perday"
  | "perweek"
  | "permonth"
  | "distributed"
  | "distribution";

/**
 * An extended charge with non-linear temporal distribution.
 *
 * Similar to `MaterialAllocation`, but for monetary amounts.
 *
 * Phase 10 complement (C2.10): after `attach()`, `turnover(period)` uses the
 * unified distribution of `distribution.ts` respecting `timebasis`
 * (§3.1–§3.6). It replaces the ad-hoc calculation (`amount/7` for
 * perweek/permonth, `perDiem` for perday) the parser used to do.
 */
export class ExtendedCharge {
  /** Amount distributed over the task execution. */
  readonly amount: number;
  /** How the amount is spread over the task execution. */
  readonly modifier: ExtendedChargeModifier;
  /** Explicit fractional split used when `modifier` is `"distribution"`. */
  readonly distribution?: number[];

  // Filled in by attach(). When missing, turnover() returns 0.
  private _task: Task | null = null;
  private _scIdx: number = 0;
  private _ctx: DistributionContext | null = null;

  /**
   * Creates an extended charge.
   *
   * @param amount Amount to distribute.
   * @param modifier How the amount is spread over time.
   * @param distribution Fractions used by the `"distribution"` modifier; must
   *   sum to 1.
   * @throws {Error} When the fractions do not sum to 1.
   */
  constructor(
    amount: number,
    modifier: ExtendedChargeModifier,
    distribution?: number[],
  ) {
    this.amount = amount;
    this.modifier = modifier;
    this.distribution = distribution;

    // Validation
    if (distribution) {
      const sum = distribution.reduce((a, b,) => a + b, 0,);
      if (Math.abs(sum - 1.0,) > 0.001) {
        throw new Error(
          `Extended charge distribution must sum to 1.0, got ${sum}`,
        );
      }
    }
  }

  /**
   * Attaches the calculation context: the owning task, the scenario and an
   * already resolved `DistributionContext` — typically built from the task
   * `resolvedTimebasis` in `prepareScheduling()`.
   *
   * @param task Task that owns the charge.
   * @param scIdx Scenario index.
   * @param ctx Distribution context (calendar, leaves, timebasis).
   */
  attach(task: Task, scIdx: number, ctx: DistributionContext,): void {
    this._task = task;
    this._scIdx = scIdx;
    this._ctx = ctx;
  }

  /**
   * Portion of this charge that falls on `period` (§3.1–§3.6).
   *
   * Returns 0 when the charge was not attached to a scheduled task, or when the
   * period does not intersect the task interval.
   *
   * @param period Window to measure.
   */
  turnover(period: TimeInterval,): number {
    if (!this._task || !this._ctx) return 0;
    const scenario = this._task.scenarioData(this._scIdx,);
    const taskStart = scenario.a("start",) as ZonedDateTime | null;
    const taskEnd = scenario.a("end",) as ZonedDateTime | null;
    if (!taskStart || !taskEnd) return 0;

    const timeZone = this._task.project.timezone;
    const taskStartDay = taskStart.toPlainDate();
    const taskEndDay = taskEnd.toPlainDate();
    const periodStartDay = instantToZonedDateTime(
      period.start,
      timeZone,
    ).toPlainDate();
    const periodEndDay = instantToZonedDateTime(
      period.end,
      timeZone,
    ).toPlainDate();

    // Point case (§3.2): onstart/onEnd — the local calendar date is contained
    // in the inclusive report period.
    if (this.modifier === "onstart") {
      return dayInPeriod(taskStartDay, periodStartDay, periodEndDay,)
        ? this.amount
        : 0;
    }
    if (this.modifier === "onend") {
      return dayInPeriod(taskEndDay, periodStartDay, periodEndDay,)
        ? this.amount
        : 0;
    }

    // Day-level intersection (inclusive) — distribution iterates discrete
    // calendar dates, so the report period includes both boundary dates.
    const a = laterDate(taskStartDay, periodStartDay,);
    const b = earlierDate(taskEndDay, periodEndDay,);
    if (temporal.PlainDate.compare(a, b,) > 0) return 0;
    const ctx = this._ctx;

    switch (this.modifier) {
      case "perhour":
      case "perday":
      case "perweek":
      case "permonth":
        return perPeriod(
          this.modifier as PeriodModifier,
          this.amount,
          a,
          b,
          ctx,
        );
      case "distributed": {
        const totalEligible = countEligibleDays(taskStartDay, taskEndDay, ctx,);
        if (totalEligible === 0) return 0;
        const interEligible = countEligibleDays(a, b, ctx,);
        return this.amount * interEligible / totalEligible;
      }
      case "distribution": {
        const fr = this.distribution ?? [];
        if (fr.length === 0) return 0;
        const perDay = distributeFractions(
          this.amount,
          fr,
          taskStartDay,
          taskEndDay,
          ctx,
        );
        let sum = 0;
        let idx = 0;
        for (
          let day = taskStartDay;
          temporal.PlainDate.compare(day, taskEndDay,) <= 0;
          day = day.add({ days: 1, },)
        ) {
          const eligible = ctx.timebasis === "duration" ||
            (ctx.isWorkingCalendarDay(day,) && !inLeaves(day, ctx.leaves,));
          if (!eligible) continue;
          if (
            temporal.PlainDate.compare(day, a,) >= 0 &&
            temporal.PlainDate.compare(day, b,) <= 0
          ) {
            sum += perDay[idx] ?? 0;
          }
          idx++;
        }
        return sum;
      }
      default:
        return 0;
    }
  }

  /**
   * Immutable deep copy.
   *
   * Returns `this` (immutable) for compatibility with `deepClone`.
   */
  deepClone(): this {
    return this;
  }
}

function laterDate(a: PlainDate, b: PlainDate,): PlainDate {
  return temporal.PlainDate.compare(a, b,) >= 0 ? a : b;
}

function earlierDate(a: PlainDate, b: PlainDate,): PlainDate {
  return temporal.PlainDate.compare(a, b,) <= 0 ? a : b;
}

/** Whether a calendar date falls inside the inclusive report period. */
function dayInPeriod(
  day: PlainDate,
  start: PlainDate,
  end: PlainDate,
): boolean {
  return temporal.PlainDate.compare(day, start,) >= 0 &&
    temporal.PlainDate.compare(day, end,) <= 0;
}
