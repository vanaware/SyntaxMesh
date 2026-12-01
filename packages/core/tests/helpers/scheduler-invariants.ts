/**
 * Scheduler invariant checks and the rich fixture model — shared by
 * `invariants/scheduler_invariants_test.ts` and `fuzz/scheduler_fuzz_test.ts`.
 *
 * Lives outside `*_test.ts` on purpose: importing helpers from a test module
 * re-registers its whole suite in every importing file (Deno discovers tests
 * per module), running the same assertions twice.
 */
import type { Project, } from "../../src/model/project.ts";
import { Task, } from "../../src/model/task.ts";
import type { TaskScenario, } from "../../src/model/task-scenario.ts";
import { Resource, } from "../../src/model/resource.ts";
import { Allocation, } from "../../src/scheduling/allocation.ts";
import { TaskDependency, } from "../../src/scheduling/task-dependency.ts";
import {
  type Instant,
  temporal,
  type ZonedDateTime,
} from "../../src/time/temporal.ts";
import { createTestProject, } from "../fixtures/create-test-project.ts";

/** Extrai a data ISO (AAAA-MM-DD) de um `ZonedDateTime` ou `null`. */
export function isoDate(v: unknown,): string | null {
  return v instanceof temporal.ZonedDateTime
    ? v.toPlainDate().toString()
    : null;
}

/** Converte uma data de cenário em seu instante absoluto, quando definida. */
export function instantOf(v: unknown,): Instant | null {
  if (v instanceof temporal.Instant) return v;
  if (v instanceof temporal.ZonedDateTime) return v.toInstant();
  return null;
}

/** Compara dois instantes por nanossegundos, sem aritmética de epoch. */
export function compareInstants(a: Instant, b: Instant,): number {
  if (a.epochNanoseconds < b.epochNanoseconds) return -1;
  if (a.epochNanoseconds > b.epochNanoseconds) return 1;
  return 0;
}

/**
 * Canonical fixture date for the scheduler input contract. Scheduled values
 * are asserted through the same Temporal getters.
 */
export function schedulerInputDate(value: ZonedDateTime,): ZonedDateTime {
  return value;
}

/** Enumera as tasks do projeto em lista flat (PropertySet já é achatado). */
export function allTasks(project: Project,): Task[] {
  return project.tasks.toArray() as unknown as Task[];
}

/** Roda todas as 7 invariantes sobre um projeto recém-agendado. */
export function checkInvariants(project: Project,): string[] {
  const violations: string[] = [];
  const projStart = project.start!.toInstant();
  const projEnd = project.end!.toInstant();

  for (const task of allTasks(project,)) {
    const sc = task.scenarioData(0,) as TaskScenario;
    const scheduled = Boolean(task.getForScenario("scheduled", 0,),);
    const start = sc.start;
    const end = sc.end;
    const id = task.fullId;

    // 1. scheduled → start !== null
    if (scheduled && start === null) {
      violations.push(`${id}: scheduled mas start=null`,);
    }
    // 2. scheduled → end !== null
    if (scheduled && end === null) {
      violations.push(`${id}: scheduled mas end=null`,);
    }
    // 3. start <= end (quando ambos definidos)
    const s = instantOf(start,);
    const e = instantOf(end,);
    if (s !== null && e !== null && compareInstants(s, e,) > 0) {
      violations.push(
        `${id}: start (${isoDate(start,)}) > end (${isoDate(end,)})`,
      );
    }
    // 4. milestone → start == end
    const isMilestone = Boolean(task.getForScenario("milestone", 0,),) ||
      sc.durationType() === "milestone";
    if (
      isMilestone && s !== null && e !== null &&
      compareInstants(s, e,) !== 0
    ) {
      violations.push(
        `${id}: milestone com start (${isoDate(start,)}) ≠ end (${
          isoDate(end,)
        })`,
      );
    }
    // 6. dentro do range do projeto OU isRunAway
    if (
      s !== null && e !== null && !sc.isRunAway() &&
      (compareInstants(s, projStart,) < 0 || compareInstants(e, projEnd,) > 0)
    ) {
      violations.push(
        `${id}: fora do range do projeto ` +
          `(${project.start}..${project.end}) sem isRunAway ` +
          `— start=${isoDate(start,)} end=${isoDate(end,)}`,
      );
    }
    // 7. doneEffort <= effort (quando effort está definido)
    const effort = task.getForScenario("effort", 0,);
    if (typeof effort === "number" && effort > 0) {
      const done = sc.doneEffort();
      // tolerância de 1 slot de arredondamento
      if (done > effort + 1) {
        violations.push(
          `${id}: doneEffort (${done}) > effort (${effort})`,
        );
      }
    }
    // 5. dependências respeitadas
    const deps = (task.getForScenario("depends", 0,) as TaskDependency[]) ??
      [];
    for (const dep of deps) {
      const target = dep.task;
      if (!target) continue;
      const targetScenario = target.scenarioData(0,) as TaskScenario;
      const targetDate = dep.onEnd ? targetScenario.end : targetScenario.start;
      const ref = instantOf(targetDate,);
      if (ref === null || s === null) continue;
      if (compareInstants(s, ref,) < 0) {
        violations.push(
          `${id}: start (${isoDate(start,)}) < ` +
            `${target.fullId}.${dep.onEnd ? "end" : "start"} ` +
            `(${isoDate(targetDate,)})`,
        );
      }
    }
  }
  return violations;
}

/**
 * Modelo rico com containers, milestones, effortTasks e dependências —
 * exercita todos os 7 invariantes num único `schedule()`.
 */
export function richModel(): Project {
  const project = createTestProject(1,);
  const dev = new Resource(project, "dev", "Dev", null,);

  // Container “phase1” com duas effortTasks sequenciais.
  const phase1 = new Task(project, "phase1", "Phase 1", null,);
  const t1 = new Task(project, "t1", "T1", phase1,);
  const t2 = new Task(project, "t2", "T2", phase1,);
  t1.setForScenario("effort", 8, 0,);
  t1.setForScenario("allocate", [new Allocation([dev,],),], 0,);
  t2.setForScenario("effort", 8, 0,);
  t2.setForScenario("allocate", [new Allocation([dev,],),], 0,);
  // t2 depende de t1 (onEnd).
  const dep = new TaskDependency("phase1.t1", true,);
  t2.setForScenario("depends", [dep,], 0,);

  // Milestone automático: t3 sem effort/booking/allocate, com milestone:true.
  const t3 = new Task(project, "t3", "T3", null,);
  t3.setForScenario("milestone", true, 0,);
  t3.setForScenario(
    "start",
    schedulerInputDate(
      temporal.ZonedDateTime.from("2026-01-15T00:00:00Z[UTC]",),
    ),
    0,
  );

  return project;
}
