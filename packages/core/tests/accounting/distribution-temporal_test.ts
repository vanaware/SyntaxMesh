import { describe, it, } from "@std/testing/bdd";
import { assertEquals, } from "@std/assert";
import {
  countEligibleDays,
  countWorkingHours,
  distributeDays,
  distributeFractions,
  type DistributionContext,
  perPeriod,
} from "../../src/accounting/distribution.ts";
import { type PlainDate, temporal, } from "../../src/time/temporal.ts";

const date = (value: string,): PlainDate => temporal.PlainDate.from(value,);
const monFri = (day: PlainDate,): boolean =>
  day.dayOfWeek >= 1 && day.dayOfWeek <= 5;

function context(
  overrides: Partial<DistributionContext> = {},
): DistributionContext {
  return {
    timebasis: "duration",
    isWorkingCalendarDay: monFri,
    leaves: [],
    weekStartsMonday: true,
    workingHoursPerDay: 8,
    ...overrides,
  };
}

describe("Temporal accounting distribution", () => {
  it("counts inclusive PlainDate days without millisecond arithmetic", () => {
    assertEquals(
      countEligibleDays(date("2026-04-27",), date("2026-05-08",), context(),),
      12,
    );
  });

  it("uses PlainDate leaves and calendar callbacks", () => {
    const ctx = context({
      timebasis: "length",
      leaves: [{
        start: date("2026-05-01",),
        end: date("2026-05-01",),
      },],
    },);
    assertEquals(
      countEligibleDays(date("2026-04-27",), date("2026-05-08",), ctx,),
      9,
    );
    assertEquals(
      countWorkingHours(
        date("2026-06-01",),
        date("2026-06-05",),
        monFri,
        8,
      ),
      40,
    );
  });

  it("preserves proportional week and month distribution", () => {
    assertEquals(
      Math.round(
        perPeriod(
          "perweek",
          5000,
          date("2026-06-03",),
          date("2026-06-17",),
          context(),
        ) * 100,
      ) / 100,
      10714.29,
    );
    assertEquals(
      Math.round(
        perPeriod(
          "permonth",
          1000,
          date("2026-01-15",),
          date("2026-11-15",),
          context(),
        ) * 100,
      ) / 100,
      10048.39,
    );
  });

  it("distributes fractions over inclusive eligible dates", () => {
    const ctx = context({
      timebasis: "length",
      leaves: [{
        start: date("2026-06-03",),
        end: date("2026-06-03",),
      },],
    },);
    const values = distributeFractions(
      1000,
      [0.5, 0.3, 0.2,],
      date("2026-06-01",),
      date("2026-06-09",),
      ctx,
    );
    assertEquals(values.length, 6,);
    assertEquals(
      Math.round(values.reduce((sum, value,) => sum + value, 0,),),
      1000,
    );
    assertEquals(
      distributeDays(1000, date("2026-06-03",), date("2026-06-03",), ctx,),
      [],
    );
  });
});
