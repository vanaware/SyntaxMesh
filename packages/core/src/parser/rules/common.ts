/**
 * TjpSyntaxRules — common rules (sub-phase 10.11.1).
 *
 * Port of the alphabetical core of `TjpSyntaxRules.rb` that does not belong to a
 * specific block: dates, intervals, numbers/durations, weekdays, times of day,
 * scenarios, macros, supplement and list utilities.
 *
 * The actions are non-arrow functions: `this` is the `ProjectFileParser` and the
 * token values live in `this.val` (the equivalent of Ruby's `@val`).
 *
 * @see docs/taskjuggler/lib/taskjuggler/TjpSyntaxRules.rb
 */
import {
  parseTjDate,
  zonedAddSeconds,
  type ZonedDateTime,
  zonedStep,
  zonedToStr,
} from "../../time/temporal.ts";
import { Percent, } from "../../time/percent.ts";
import { Project, } from "../../model/project.ts";
import { TimeInterval, } from "../../time/time-interval.ts";
import { Macro, Template, } from "../../lexer/macro-table.ts";
import type { ProjectFileParser, } from "../project-file-parser.ts";
import { rule, } from "./helpers.ts";

/**
 * Resolves a `DATE` token value to a canonical `ZonedDateTime` in the project's
 * explicit timezone. The scanner now hands the rule raw date TEXT (25.7.2), so
 * a `string` is parsed with `project.timezone` (UTC default) — never the
 * process-global `currentTimeZone`. An already-resolved value (the `%{date +
 * interval}` arithmetic branch) passes straight through.
 */
const dateOf = (parser: ProjectFileParser, v: unknown,): ZonedDateTime => {
  const tz = (parser.project?.get("timezone",) as string) ?? "UTC";
  return typeof v === "string" ? parseTjDate(v, tz,) : v as ZonedDateTime;
};
/** Whole seconds since epoch (legacy `LegacyTime#toSeconds`). */
const epochSeconds = (v: ZonedDateTime,): number =>
  Math.floor(v.toInstant().epochMilliseconds / 1000,);
const asIv = (v: unknown,): TimeInterval => v as TimeInterval;

/** Calendar conversion factors (seconds per unit). */
const CONV_CAL = [60, 3600, 86400, 604800, 2629440.48, 31536000,];

/**
 * Working-time conversion factors (days/weeks/etc. use the project's daily
 * working hours). Indices 2+ depend on the project.
 */
function convWork(parser: ProjectFileParser,): number[] {
  const daily = (parser.project?.get("dailyworkinghours",) as number) ?? 8;
  const yearly = (parser.project?.get("yearlyworkingdays",) as number) ??
    260.714;
  const weekly = parser.project ? parser.project.weeklyWorkingDays() : 5;
  return [
    60,
    3600,
    3600 * daily,
    3600 * daily * weekly,
    3600 * daily * (yearly / 12),
    3600 * daily * yearly,
  ];
}

function granularity(parser: ProjectFileParser,): number {
  return (parser.project?.get("scheduleGranularity",) as number) ?? 3600;
}

/** Registers the common rule block. */
export function registerCommonRules(p: ProjectFileParser,): void {
  // ------------------------------------------------------------------
  // Numbers and durations
  // ------------------------------------------------------------------
  rule(p, "number", () => {
    p.singlePattern("$INTEGER",);
    p.singlePattern("$FLOAT",);
  },);

  /**
   * Signed number (Adendo Extra §12.1, 14C.13.3).
   *
   * The scanner faithful to `ProjectFileScanner.rb:95-98` produces no signed
   * number — the `-` falls into the single-character literal. Only the stock
   * booking grammar uses this rule (a negative quantity = issue/reversal); the
   * rest of the grammar stays as in TJ.
   */
  rule(p, "signedNumber", () => {
    p.pattern(["!number",], function (this: ProjectFileParser,): unknown {
      return Number(this.val[0],);
    },);
    p.pattern(["_-", "!number",], function (this: ProjectFileParser,): unknown {
      return -Number(this.val[1],);
    },);
  },);

  /**
   * Type keyword of the resource booking, **optional** (Adendo Extra §12.3,
   * 14C.15.1–2; wave D4).
   *
   * `resource` is the explicit form of the target naming
   * (charge|resource|material); `effort` remains as a reading alias (tj3, phase
   * 8.1); the absence of the keyword (`booking <ref> <interval>`) is the TJ
   * canonical form (`TjpSyntaxRules.rb:6001`, `:4771`). There is no ambiguity
   * with the resource/task reference because `State#transition` prefers the
   * literal (`_resource`/`_effort`) over the variable `$ID`/`$STRING`.
   */
  rule(p, "bookingResourceKeyword", () => {
    p.optional();
    p.pattern(["_resource",], () => "resource",);
    p.pattern(["_effort",], () => "effort",);
  },);

  /** Optional `value` keyword in `booking charge` (Adendo Extra §12.3). */
  rule(p, "bookingValueKeyword", () => {
    p.optional();
    p.pattern(["_value",], () => "value",);
  },);

  rule(p, "durationUnit", () => {
    p.pattern(["_min",], function (this: ProjectFileParser,): unknown {
      return 0;
    },);
    p.descr("minutes",);
    p.pattern(["_h",], () => 1,);
    p.descr("hours",);
    p.pattern(["_d",], () => 2,);
    p.descr("days",);
    p.pattern(["_w",], () => 3,);
    p.descr("weeks",);
    p.pattern(["_m",], () => 4,);
    p.descr("months",);
    p.pattern(["_y",], () => 5,);
    p.descr("years",);
  },);

  rule(p, "durationUnitOrPercent", () => {
    p.pattern(["_%",], () => -1,);
    p.descr("percentage of reported period",);
    p.pattern(["_min",], () => 0,);
    p.descr("minutes",);
    p.pattern(["_h",], () => 1,);
    p.descr("hours",);
    p.pattern(["_d",], () => 2,);
    p.descr("days",);
  },);

  rule(p, "workingDuration", () => {
    p.pattern(
      ["!number", "!durationUnit",],
      function (this: ProjectFileParser,): unknown {
        const factors = convWork(this,);
        // The result will always be in number of time slots.
        return Math.round(
          (Number(this.val[0],) * factors[Number(this.val[1],)]!) /
            granularity(this,),
        );
      },
    );
    p.arg(0, "value", "A floating point or integer number",);
  },);

  rule(p, "nonZeroWorkingDuration", () => {
    p.pattern(
      ["!workingDuration",],
      function (this: ProjectFileParser,): unknown {
        const slots = Number(this.val[0],);
        if (slots <= 0) {
          this.error(
            "working_duration_too_small",
            "Duration values must be at least " +
              `${
                granularity(this,) / 60
              } minutes (your timingresolution) long.`,
          );
        }
        return slots;
      },
    );
  },);

  rule(p, "workingDurationPercent", () => {
    p.pattern(
      ["!number", "!durationUnitOrPercent",],
      function (this: ProjectFileParser,): unknown {
        const unit = Number(this.val[1],);
        if (unit >= 0) {
          // Absolute value in minutes, hours or days.
          const factors = convWork(this,);
          return Math.round(
            (Number(this.val[0],) * factors[unit]!) / granularity(this,),
          );
        }
        // Percentage values are always returned as float in [0.0, 1.0].
        if (Number(this.val[0],) < 0 || Number(this.val[0],) > 100) {
          this.error(
            "illegal_percentage",
            "Percentage values must be between 0 and 100%.",
            this.sourceFileInfo[1] ?? null,
          );
        }
        // `Percent` preserves Ruby's Integer/Float distinction — without it
        // `work 100%` (= 1.0) would become 1 slot in `TimeSheetRecord#work=`.
        return new Percent(Number(this.val[0],) / 100,);
      },
    );
    p.arg(0, "value", "A floating point or integer number",);
  },);

  rule(p, "calendarDuration", () => {
    p.pattern(
      ["!number", "!durationUnit",],
      function (this: ProjectFileParser,): unknown {
        return Math.trunc(
          Number(this.val[0],) * CONV_CAL[Number(this.val[1],)]! /
            granularity(this,),
        );
      },
    );
    p.arg(0, "value", "A floating point or integer number",);
  },);

  rule(p, "intervalDuration", () => {
    p.pattern(
      ["!number", "!durationUnit",],
      function (this: ProjectFileParser,): unknown {
        const num = Number(this.val[0],);
        const unitIdx = Number(this.val[1],);
        if (num === 0) {
          this.error(
            "zero_duration",
            "The interval duration may not be 0.",
            this.sourceFileInfo[1] ?? null,
          );
        }
        let duration = Math.trunc(num * CONV_CAL[unitIdx]!,);
        const resolution = this.project ? granularity(this,) : 3600;
        if (unitIdx === 4) {
          // Months: align the duration with the timing resolution.
          duration = Math.trunc(duration / resolution,) * resolution;
        }
        if (duration % resolution !== 0) {
          this.error(
            "iv_duration_not_aligned",
            "The interval duration must be a multiple of the specified " +
              `timing resolution (${resolution / 60} min) of the project.`,
          );
        }
        return duration;
      },
    );
    p.arg(
      0,
      "duration",
      "The duration of the interval. May not be 0 and must be a multiple " +
        "of [[timingresolution]].",
    );
  },);

  // ------------------------------------------------------------------
  // Datas
  // ------------------------------------------------------------------
  rule(p, "date", () => {
    p.pattern(
      ["!dateCalcedOrNot",],
      function (this: ProjectFileParser,): unknown {
        const t = dateOf(this, this.val[0],);
        // Ruby: `@project.nil? ? Project.maxScheduleGranularity :
        // @project['scheduleGranularity']`.
        const resolution = this.project
          ? granularity(this,)
          : Project.maxScheduleGranularity();
        if (epochSeconds(t,) % resolution !== 0) {
          this.error(
            "misaligned_date",
            "The date must be aligned to the timing resolution (" +
              `${resolution / 60} min) of the project.`,
            this.sourceFileInfo[0] ?? null,
          );
        }
        return t;
      },
    );
    p.doc(
      "date",
      "A DATE is a date and time specification similar to ISO 8601: " +
        "<nowiki>YYYY-MM-DD[-hh:mm[:ss]][-TIMEZONE]</nowiki>. " +
        "Dates must be aligned with the " +
        "[[timingresolution]]. Simple date calculations are supported: " +
        "%{2009-11-01 + 8m}.",
    );
  },);

  rule(p, "dateCalcedOrNot", () => {
    p.singlePattern("$DATE",);
    p.pattern(
      ["_%", "_{", "$DATE", "!plusOrMinus", "!intervalDuration", "_}",],
      function (this: ProjectFileParser,): unknown {
        const base = dateOf(this, this.val[2],);
        const seconds = Number(this.val[4],);
        return zonedAddSeconds(
          base,
          this.val[3] === "+" ? seconds : -seconds,
        );
      },
    );
  },);

  rule(p, "valDate", () => {
    p.pattern(
      ["!date",],
      function (this: ProjectFileParser,): unknown {
        const t = dateOf(this, this.val[0],);
        const start = this.project?.start;
        const end = this.project?.end;
        if (
          start && end &&
          (epochSeconds(t,) < epochSeconds(start,) ||
            epochSeconds(t,) > epochSeconds(end,))
        ) {
          this.error(
            "date_in_range",
            // Ruby fidelity: two spaces before the dash (TjpSyntaxRules.rb:7509).
            `Date ${zonedToStr(t,)} must be within the project time frame ` +
              `${zonedToStr(start,)}  - ${zonedToStr(end,)}`,
            this.sourceFileInfo[0] ?? null,
          );
        }
        return t;
      },
    );
  },);

  // ------------------------------------------------------------------
  // Intervalos
  // ------------------------------------------------------------------
  rule(p, "intervalEnd", () => {
    p.pattern(
      ["_-", "!date",],
      function (this: ProjectFileParser,): unknown {
        return [0, this.val[1],];
      },
    );
    p.pattern(
      ["_+", "!intervalDuration",],
      function (this: ProjectFileParser,): unknown {
        return [1, this.val[1],];
      },
    );
  },);

  rule(p, "intervalOptionalEnd", () => {
    p.optional();
    p.pattern(
      ["_-", "!date",],
      function (this: ProjectFileParser,): unknown {
        return [0, this.val[1],];
      },
    );
    p.pattern(
      ["_+", "!intervalDuration",],
      function (this: ProjectFileParser,): unknown {
        return [1, this.val[1],];
      },
    );
  },);

  const makeInterval = (parser: ProjectFileParser,): TimeInterval | null => {
    const start = dateOf(parser, parser.val[0],);
    const endSpec = parser.val[1] as [number, unknown,] | null | undefined;
    if (endSpec) {
      const [mode, spec,] = endSpec;
      if (mode === 0) {
        const end = dateOf(parser, spec,);
        if (epochSeconds(start,) >= epochSeconds(end,)) {
          parser.error(
            "start_before_end",
            `The end date (${zonedToStr(end,)}) must be after the start date ` +
              `(${zonedToStr(start,)}).`,
            parser.sourceFileInfo[0] ?? null,
          );
        }
        return new TimeInterval(start.toInstant(), end.toInstant(),);
      }
      return new TimeInterval(
        start.toInstant(),
        zonedAddSeconds(start, Number(spec,),).toInstant(),
      );
    }
    return new TimeInterval(
      start.toInstant(),
      zonedStep(start, "day",).toInstant(),
    );
  };

  rule(p, "interval", () => {
    p.pattern(
      ["!date", "!intervalEnd",],
      function (this: ProjectFileParser,): unknown {
        return makeInterval(this,);
      },
    );
    p.doc(
      "interval2",
      "A date interval is either 'start - end' (both DATEs) or " +
        "'start + duration'. See [[timingresolution]].",
    );
  },);

  rule(p, "intervalOrDate", () => {
    p.pattern(
      ["!date", "!intervalOptionalEnd",],
      function (this: ProjectFileParser,): unknown {
        return makeInterval(this,);
      },
    );
    p.doc(
      "interval3",
      "Three forms: 'start - end', bare start (24h assumed) or " +
        "'start + duration'.",
    );
  },);

  rule(p, "valInterval", () => {
    p.pattern(
      ["!date", "!intervalEnd",],
      function (this: ProjectFileParser,): unknown {
        const iv = makeInterval(this,);
        if (iv) this.checkInterval(iv,);
        return iv;
      },
    );
  },);

  rule(p, "valIntervalOrDate", () => {
    p.pattern(
      ["!date", "!intervalOptionalEnd",],
      function (this: ProjectFileParser,): unknown {
        const iv = makeInterval(this,);
        if (iv) this.checkInterval(iv,);
        return iv;
      },
    );
  },);

  rule(p, "intervals", () => {
    p.listRule("moreIntervals", "!intervalOrDate",);
  },);

  rule(p, "valIntervals", () => {
    p.listRule("moreValIntervals", "!valIntervalOrDate",);
  },);

  rule(p, "intervalOptional", () => {
    p.optional();
    p.singlePattern("!interval",);
  },);

  rule(p, "intervalsOptional", () => {
    p.optional();
    p.singlePattern("!intervals",);
  },);

  // ------------------------------------------------------------------
  // IDs e dias/horas
  // ------------------------------------------------------------------
  rule(p, "idOrAbsoluteId", () => {
    p.singlePattern("$ID",);
    p.singlePattern("$ABSOLUTE_ID",);
  },);

  rule(p, "moreBangs", () => {
    p.optional();
    p.repeatable();
    p.singlePattern("_!",);
  },);

  rule(p, "relativeId", () => {
    p.pattern(
      ["_!", "!moreBangs", "!idOrAbsoluteId",],
      function (this: ProjectFileParser,): unknown {
        let str = "!";
        const bangs = this.val[1] as string[] | null;
        if (bangs) {
          for (const _bang of bangs) str += "!";
        }
        return str + String(this.val[2],);
      },
    );
  },);

  rule(p, "weekday", () => {
    const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat",];
    days.forEach((day, idx,) => {
      p.pattern([`_${day}`,], () => idx,);
    },);
  },);

  rule(p, "weekDayIntervalEnd", () => {
    p.optional();
    p.pattern(
      ["_-", "!weekday",],
      function (this: ProjectFileParser,): unknown {
        return this.val[1];
      },
    );
    p.arg(
      1,
      "end weekday",
      "Weekday (sun - sat). It is included in the interval.",
    );
  },);

  rule(p, "weekDayInterval", () => {
    p.pattern(
      ["!weekday", "!weekDayIntervalEnd",],
      function (this: ProjectFileParser,): unknown {
        const weekDays: boolean[] = [
          false,
          false,
          false,
          false,
          false,
          false,
          false,
        ];
        const first = Number(this.val[0],);
        const last = this.val[1] === undefined || this.val[1] === null
          ? null
          : Number(this.val[1],);
        if (last === null) {
          weekDays[first] = true;
        } else {
          let d = first;
          for (;;) {
            weekDays[d] = true;
            if (d === last) break;
            d = (d + 1) % 7;
          }
        }
        return weekDays;
      },
    );
    p.arg(0, "weekday", "Weekday (sun - sat)",);
  },);

  rule(p, "moreListOfDays", () => {
    p.commaListRule("!weekDayInterval",);
  },);

  rule(p, "listOfDays", () => {
    p.pattern(
      ["!weekDayInterval", "!moreListOfDays",],
      function (this: ProjectFileParser,): unknown {
        const weekDays: boolean[] = [
          false,
          false,
          false,
          false,
          false,
          false,
          false,
        ];
        const lists = ([this.val[0],] as unknown[]).concat(
          (this.val[1] as unknown[] | null) ?? [],
        );
        for (const rawList of lists) {
          const dayList = rawList as boolean[];
          for (let i = 0; i < 7; i++) {
            if (dayList[i]) weekDays[i] = true;
          }
        }
        return weekDays;
      },
    );
  },);

  rule(p, "timeInterval", () => {
    p.pattern(
      ["$TIME", "_-", "$TIME",],
      function (this: ProjectFileParser,): unknown {
        if (Number(this.val[0],) >= Number(this.val[2],)) {
          this.error(
            "time_interval",
            "End time of interval must be larger than start time",
            this.sourceFileInfo[0] ?? null,
          );
        }
        return [this.val[0], this.val[2],];
      },
    );
  },);

  rule(p, "moreTimeIntervals", () => {
    p.commaListRule("!timeInterval",);
  },);

  rule(p, "listOfTimes", () => {
    p.pattern(["_off",], () => [],);
    p.pattern(
      ["!timeInterval", "!moreTimeIntervals",],
      function (this: ProjectFileParser,): unknown {
        return [this.val[0],].concat(
          (this.val[1] as unknown[] | null) ?? [],
        );
      },
    );
  },);

  // ------------------------------------------------------------------
  // Scenarios
  // ------------------------------------------------------------------
  const scenarioIdxOf = (
    parser: ProjectFileParser,
    id: unknown,
    errId: string,
  ): number | undefined => {
    const idx = parser.project?.scenarioIdx(String(id,),);
    if (idx === undefined) {
      // Ruby: `unknown_scenario_id` keeps the colon (TjpSyntaxRules.rb:3110),
      // `unknown_scenario_idx` drops it (TjpSyntaxRules.rb:5228). F21 26.5.
      const msg = errId === "unknown_scenario_idx"
        ? `Unknown scenario ${String(id,)}`
        : `Unknown scenario: ${String(id,)}`;
      parser.error(
        errId,
        msg,
        parser.sourceFileInfo[0] ?? null,
      );
    }
    parser.scenarioIdx = idx ?? 0;
    return idx;
  };

  rule(p, "scenarioId", () => {
    p.pattern(
      ["$ID",],
      function (this: ProjectFileParser,): unknown {
        return scenarioIdxOf(this, this.val[0], "unknown_scenario_id",);
      },
    );
    p.arg(0, "scenario", "ID of a defined scenario",);
  },);

  rule(p, "scenarioIdx", () => {
    p.pattern(
      ["$ID",],
      function (this: ProjectFileParser,): unknown {
        return scenarioIdxOf(this, this.val[0], "unknown_scenario_idx",);
      },
    );
  },);

  rule(p, "scenarioIdCol", () => {
    p.pattern(
      ["$ID_WITH_COLON",],
      function (this: ProjectFileParser,): unknown {
        return scenarioIdxOf(this, this.val[0], "unknown_scenario_id",);
      },
    );
  },);

  rule(p, "optionalScenarioIdCol", () => {
    p.optional();
    p.pattern(
      ["$ID_WITH_COLON",],
      function (this: ProjectFileParser,): unknown {
        return scenarioIdxOf(this, this.val[0], "unknown_scenario_id",);
      },
    );
  },);

  rule(p, "scenarioIdList", () => {
    p.listRule("moreScnarioIdList", "!scenarioIdx",);
  },);

  // ------------------------------------------------------------------
  // Tokens simples
  // ------------------------------------------------------------------
  rule(p, "yesNo", () => {
    p.pattern(["_yes",], () => true,);
    p.pattern(["_no",], () => false,);
  },);

  rule(p, "allOrNone", () => {
    p.pattern(["_all",], () => 1,);
    p.pattern(["_none",], () => 0,);
  },);

  rule(p, "plusOrMinus", () => {
    p.singlePattern("_+",);
    p.singlePattern("_-",);
  },);

  rule(p, "optionalMinus", () => {
    p.optional();
    p.pattern(["_-",], () => true,);
  },);

  rule(p, "optionalPercent", () => {
    p.optional();
    p.pattern(
      ["!number", "_%",],
      function (this: ProjectFileParser,): unknown {
        return Number(this.val[0],) / 100;
      },
    );
  },);

  rule(p, "optionalID", () => {
    p.optional();
    p.pattern(
      ["$ID",],
      function (this: ProjectFileParser,): unknown {
        return this.val[0];
      },
    );
    p.arg(
      0,
      "id",
      "An optional ID. If you ever want to reference this property, you " +
        "must specify your own unique ID. If no ID is specified, one will " +
        "be automatically generated.",
    );
  },);

  rule(p, "optionalVersion", () => {
    p.optional();
    p.pattern(
      ["$STRING",],
      function (this: ProjectFileParser,): unknown {
        return this.val[0];
      },
    );
    p.arg(
      0,
      "version",
      'An optional version ID. If not specified, it defaults to "1.0".',
    );
  },);

  // ------------------------------------------------------------------
  // Macros and supplement
  // ------------------------------------------------------------------
  rule(p, "macro", () => {
    p.pattern(
      ["_macro", "$ID", "$MACRO",],
      function (this: ProjectFileParser,): unknown {
        const name = String(this.val[1],);
        const sfi = this.sourceFileInfo[0] ?? this.getSourceFileInfo()!;
        if (this.scannerHasMacro(name,)) {
          // Ruby's frozen path (phase 10): macro+macro is a warning.
          this.warning("marco_redefinition", `Redefining macro ${name}`,);
        } else if (this.scannerHasTemplate(name,)) {
          // Unified namespace (phase 23, §4.5): a collision with a template is
          // an error.
          this.error(
            "name_redefined",
            `'${name}' já definido como template; não pode ser redefinido ` +
              "como macro",
            sfi,
          );
          return null;
        }
        this.addScannerMacro(
          new Macro(name, String(this.val[2],), sfi,),
        );
        return null;
      },
    );
    p.doc(
      "macro",
      "Defines a text fragment inserted via ${ID}. Body in square " +
        "brackets: macro FOO <nowiki>[ This ${1} text ]</nowiki>. " +
        "Arguments must be double-quoted. ${?foo} expands to nothing if foo " +
        "is undefined.",
    );
    p.example("Macro-1",);
  },);

  // SyntaxMesh extension (phase 23, ADR 033): `template` reuses the macro body
  // collection and adds the named parameter list.
  rule(p, "template", () => {
    p.pattern(
      ["_template", "$ID", "$TEMPLATE",],
      function (this: ProjectFileParser,): unknown {
        const name = String(this.val[1],);
        const body = String(this.val[2],);
        const sfi = this.sourceFileInfo[0] ?? this.getSourceFileInfo()!;
        const params = this.takeScannerTemplateParams();
        const added = this.addScannerTemplate(
          new Template(name, body, params, sfi,),
        );
        if (!added.ok) {
          if (added.reason === "bad_name") {
            this.error(
              "template_bad_name",
              "nome de template deve começar com letra maiúscula: " +
                `'${name}'`,
              sfi,
            );
          } else {
            this.error(
              "template_redefined",
              `'${name}' já definido como ${added.existing}; não pode ser ` +
                "redefinido como template",
              sfi,
            );
          }
        }
        return null;
      },
    );
    p.doc(
      "template",
      "Defines a template rendered by the Vento engine: template CARD " +
        '<nowiki>[ task {{ id }} "{{ nome }}" ]</nowiki> (id, nome). ' +
        'Called with ${CARD id="t1" nome="Design"}.',
    );
    p.example("Template-1",);
  },);

  const suppSet = function (this: ProjectFileParser,): unknown {
    this.idStack.push(this.property,);
    this.property = this.val[1] as ProjectFileParser["property"];
    return null;
  };

  rule(p, "supplementTask", () => {
    p.pattern(["_task", "!taskId",], suppSet,);
    p.arg(1, "task ID", "The absolute ID of an already defined task.",);
  },);

  rule(p, "supplementResource", () => {
    p.pattern(["_resource", "!resourceId",], suppSet,);
    p.arg(1, "resource ID", "The ID of an already defined resource.",);
  },);

  rule(p, "supplementAccount", () => {
    p.pattern(["_account", "!accountId",], suppSet,);
    p.arg(1, "account ID", "The ID of an already defined account.",);
  },);

  rule(p, "supplementMaterial", () => {
    p.pattern(["_material", "!materialId",], suppSet,);
    p.arg(1, "material ID", "The ID of an already defined material.",);
  },);

  rule(p, "supplementReport", () => {
    p.pattern(["_report", "!reportId",], suppSet,);
    p.arg(1, "report ID", "The absolute ID of an already defined report.",);
  },);

  rule(p, "supplement", () => {
    const pop = function (this: ProjectFileParser,): unknown {
      this.property = this.idStack.pop() ?? null;
      return null;
    };
    p.pattern(["!supplementAccount", "!accountBody",], pop,);
    p.pattern(["!supplementMaterial", "!materialBody",], pop,);
    p.pattern(["!supplementReport", "!reportBody",], pop,);
    p.pattern(["!supplementResource", "!resourceBody",], pop,);
    p.pattern(["!supplementTask", "!taskBody",], pop,);
  },);

  // ------------------------------------------------------------------
  // Dynamic report attributes (used by parseReportAttributes)
  // ------------------------------------------------------------------
  rule(p, "dynamicAttributes", () => {
    p.pattern(["!reportAttributes", ".",], null,);
  },);
}
