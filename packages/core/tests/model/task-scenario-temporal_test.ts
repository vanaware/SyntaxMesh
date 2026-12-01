/**
 * Fase 25, tarefa 25.4.4 — contrato temporal de `TaskScenario`.
 *
 * Este teste fixa a superfície temporal canônica que a tarefa 25.4.5
 * (`Migrar TaskScenario e alocações de tempo`) entregou: o `TaskScenario` fala
 * `ZonedDateTime` (fuso do projeto), e `LegacyTime`/números de epoch-milissegundo
 * saíram do domínio — as asserções de tipo e de comportamento passam.
 *
 * Autoridades do contrato:
 * - ADR 043 + tabela de posse de tipos (`fase-25-temporal-api.md` §5.2):
 *   valores de data/hora de tarefa/cenário são `ZonedDateTime` (fuso vem do
 *   projeto, nunca do host); `LegacyTime` e aritmética de milissegundos saem do
 *   domínio.
 * - `TaskTemporalAttributeTypes` (25.4.1, `task-attributes.ts`): `start`/`end`
 *   e limites `min*`/`max*` são `ZonedDateTime`; `duration`/`effort`/`length`
 *   são `Duration`.
 *
 * @see docs/syntaxmesh/fases/fase-25-temporal-api.md
 * @see docs/syntaxmesh/decisoes/043-temporal-api.md
 */
import { assertEquals, assertInstanceOf, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { assertType, type IsExact, } from "@std/testing/types";
import type { Instant, ZonedDateTime, } from "../../src/time/temporal.ts";
import { temporal, } from "../../src/time/temporal.ts";
import { Task, } from "../../src/model/task.ts";
import type { TaskScenario, } from "../../src/model/task-scenario.ts";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import type { Project, } from "../../src/model/project.ts";
import { parseTjDate, } from "../../src/time/temporal.ts";

describe("TaskScenario temporal contract", () => {
  let project: Project;
  let task: Task;
  let taskScenario: TaskScenario;

  const utcStart = "2026-01-05T09:00:00Z[UTC]";
  const utcEnd = "2026-01-08T17:00:00Z[UTC]";

  // Superfície temporal canônica: o cenário expõe datas como `ZonedDateTime`,
  // e os getters tipados e métodos derivados de datas já são re-tipados.
  it("exposes scenario dates and derived dates as ZonedDateTime", () => {
    type ExpectedScenarioDateProperties = {
      readonly start: ZonedDateTime | null;
      readonly end: ZonedDateTime | null;
    };

    assertType<
      IsExact<
        Pick<TaskScenario, "start" | "end">,
        ExpectedScenarioDateProperties
      >
    >(true,);
    assertType<
      IsExact<TaskScenario["earliestStart"], () => ZonedDateTime | null>
    >(true,);
    assertType<
      IsExact<TaskScenario["latestEnd"], () => ZonedDateTime | null>
    >(true,);
  });

  it("stores canonical ZonedDateTime bounds and returns them from the typed getters", () => {
    project = createTestProject(1,);
    task = new Task(project, "t1", "Task 1", null,);
    taskScenario = task.scenarioData(0,);

    const start = temporal.ZonedDateTime.from(utcStart,);
    const end = temporal.ZonedDateTime.from(utcEnd,);

    // unset → null (não `undefined`, não epoch ms).
    assertEquals(taskScenario.start, null,);
    assertEquals(taskScenario.end, null,);

    task.setForScenario("start", start, 0,);
    task.setForScenario("end", end, 0,);

    // O valor canônico é preservado como `ZonedDateTime` no projeto fuso.
    assertInstanceOf(taskScenario.start, temporal.ZonedDateTime,);
    assertEquals(taskScenario.start, start,);
    assertEquals(taskScenario.end, end,);
  });

  it("stores scheduler-written task dates as canonical ZonedDateTime values", () => {
    project = createTestProject(1,);
    task = new Task(project, "t4", "Task 4", null,);
    taskScenario = task.scenarioData(0,);

    const start = temporal.ZonedDateTime.from("2026-01-05T09:00:00Z[UTC]",);
    task.setForScenario("start", start, 0,);
    task.setForScenario("duration", 1, 0,);
    taskScenario.prepareScheduling();

    assertEquals(taskScenario.schedule(), true,);
    assertInstanceOf(taskScenario.a("start",), temporal.ZonedDateTime,);
    assertInstanceOf(taskScenario.a("end",), temporal.ZonedDateTime,);
    assertEquals(
      taskScenario.end!.toInstant().epochNanoseconds,
      start.add({ hours: 1, },).toInstant().epochNanoseconds,
    );
  });

  // Método derivado: a data mais antiga possível vem das dependências/pai e é
  // um `ZonedDateTime` (fuso do projeto), nunca um epoch ms cru.
  it("derives earliest start as a project-zoned ZonedDateTime", () => {
    project = createTestProject(1,);
    const parent = new Task(project, "p", "Parent", null,);
    const child = new Task(project, "c", "Child", parent,);
    const childScenario = child.scenarioData(0,);

    // Alimenta o pai com a data canônica; o contrato exige que a SAÍDA
    // derivada também seja `ZonedDateTime`.
    parent.setForScenario("start", parseTjDate("2026-01-05", "UTC",), 0,);

    // O instant esperado vem do próprio valor armazenado no pai — assim o
    // contrato não depende do fuso do host, apenas da conversão canônica na
    // fronteira pública.
    const parentInstant = (parent.scenarioData(0,).a("start",) as ZonedDateTime)
      .toInstant();

    const earliest = childScenario.earliestStart();
    assertInstanceOf(earliest, temporal.ZonedDateTime,);
    assertEquals(
      (earliest as ZonedDateTime).toInstant().epochNanoseconds,
      parentInstant.epochNanoseconds,
    );
  });

  // A disciplina de tipos canônica do projeto continua valendo para o cenário:
  // um Instant nu não é uma data de cenário válida (precisa do fuso do projeto).
  it("keeps bare Instant and epoch-millisecond numbers out of the scenario date domain", () => {
    type ScenarioDateValue = ZonedDateTime | null;
    // Um `Instant` nu NÃO satisfaz o tipo canônico de data de cenário.
    assertType<IsExact<Instant, ScenarioDateValue>>(false,);
    // Nem um número de epoch-milissegundo.
    assertType<IsExact<number, ScenarioDateValue>>(false,);

    project = createTestProject(1,);
    task = new Task(project, "t3", "Task 3", null,);
    taskScenario = task.scenarioData(0,);

    const start = temporal.ZonedDateTime.from(utcStart,);
    // Após 25.4.5, o getter tipado devolve `ZonedDateTime` — nunca um número.
    task.setForScenario("start", start, 0,);
    assertEquals(typeof taskScenario.start !== "number", true,);
    assertInstanceOf(taskScenario.start, temporal.ZonedDateTime,);
  });
});
