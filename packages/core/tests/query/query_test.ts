/**
 * Testes BDD de `Query` — estrutura, process, accessors, scale, resolve (11.6-11.10).
 *
 * @see docs/taskjuggler/lib/taskjuggler/Query.rb
 */
import { beforeEach, describe, it, } from "@std/testing/bdd";
import {
  assert,
  assertEquals,
  assertInstanceOf,
  assertThrows,
} from "@std/assert";
import { assertType, type IsExact, } from "@std/testing/types";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import { Project, } from "../../src/model/project.ts";
import { Task, } from "../../src/model/task.ts";
import { Resource, } from "../../src/model/resource.ts";
import { Account, } from "../../src/model/account.ts";
import {
  Query,
  type QueryParams,
  type QueryWindowInput,
} from "../../src/query/query.ts";
import {
  type Instant,
  temporal,
  type ZonedDateTime,
} from "../../src/time/temporal.ts";
import { RealFormat, } from "../../src/format/real-format.ts";

describe("Query — estrutura (11.6)", () => {
  let project: Project;
  beforeEach(() => {
    project = createTestProject(1,);
  },);

  it("constructor aplica params e defaults", () => {
    const task = new Task(project, "t1", "T1", null,);
    const q = new Query({ project, property: task, attributeId: "effort", },);
    assertEquals(q.project, project,);
    assertEquals(q.property, task,);
    assertEquals(q.attributeId, "effort",);
    assertEquals(q.ok, true,);
    assertEquals(q.errorMessage, null,);
    assertEquals(q.selfContained, false,);
  });

  it("expose janelas canônicas e sincroniza os índices do scoreboard", () => {
    type ExpectedQueryWindows = {
      start: ZonedDateTime | null;
      end: ZonedDateTime | null;
    };
    assertType<
      IsExact<Pick<Query, "start" | "end">, ExpectedQueryWindows>
    >(true,);
    assertType<
      IsExact<QueryWindowInput, ZonedDateTime | Instant>
    >(true,);

    const start = temporal.ZonedDateTime.from(
      "2026-01-01T00:00:00Z[UTC]",
    );
    const end = temporal.ZonedDateTime.from(
      "2026-01-02T00:00:00Z[UTC]",
    );
    const params: QueryParams = { project, start, end, };
    const q = new Query(params,);

    assertInstanceOf(q.start, temporal.ZonedDateTime,);
    assertInstanceOf(q.end, temporal.ZonedDateTime,);
    assertEquals(q.start, start,);
    assertEquals(q.end, end,);
    assertEquals(q.startIdx, project.dateToIdx(start,),);
    assertEquals(q.endIdx, project.dateToIdx(end,),);
  });

  it("start sincroniza startIdx via project.dateToIdx (11.6.2.1)", () => {
    const q = new Query({ project, },);
    const date = temporal.ZonedDateTime.from(
      "2026-01-01T00:00:00Z[UTC]",
    );
    q.start = date;
    assertInstanceOf(q.start, temporal.ZonedDateTime,);
    assertEquals(q.start, date,);
    assertEquals(q.startIdx, project.dateToIdx(date,),);
  });

  it("end sincroniza endIdx (11.6.2.2)", () => {
    const q = new Query({ project, },);
    const date = temporal.ZonedDateTime.from(
      "2026-01-02T00:00:00Z[UTC]",
    );
    q.end = date;
    assertInstanceOf(q.end, temporal.ZonedDateTime,);
    assertEquals(q.end, date,);
    assertEquals(q.endIdx, project.dateToIdx(date,),);
  });

  it("startIdx sincroniza start via idxToDate (11.6.2.3)", () => {
    const q = new Query({ project, },);
    q.startIdx = 0;
    assertEquals(q.startIdx, 0,);
    assertInstanceOf(q.start, temporal.ZonedDateTime,);
    assertEquals(q.start, project.idxToDate(0,),);
  });

  it("endIdx sincroniza end via idxToDate (11.6.2.4)", () => {
    const q = new Query({ project, },);
    q.endIdx = 24;
    assertEquals(q.endIdx, 24,);
    assertInstanceOf(q.end, temporal.ZonedDateTime,);
    assertEquals(q.end, project.idxToDate(24,),);
  });

  it("rejeita entrada legada (Date) em vez de normalizar", () => {
    project.set("timezone", "America/Sao_Paulo",);
    const q = new Query({ project, },);
    const instant = temporal.Instant.from("2026-01-01T03:00:00Z",);
    const legacy = new Date(instant.epochMilliseconds,);

    assertThrows(
      () => {
        q.start = legacy as unknown as QueryWindowInput;
      },
      Error,
    );
  });

  it("converte Instant de entrada para ZonedDateTime no fuso do projeto", () => {
    project.set("timezone", "America/New_York",);
    const q = new Query({ project, },);
    const instant: Instant = temporal.Instant.from("2026-01-01T15:00:00Z",);

    q.end = instant;

    assertInstanceOf(q.end, temporal.ZonedDateTime,);
    assertEquals(q.end?.timeZoneId, project.timezone,);
    assertEquals(q.end?.toInstant(), instant,);
    assertEquals(q.endIdx, project.dateToIdx(instant,),);
  });

  it("set start com tipo errado lança (11.6.2)", () => {
    const q = new Query({ project, },);
    assertThrows(() => {
      q.start = "2026-01-01" as unknown as ZonedDateTime;
    },);
  });

  it("dup copia campos e cria novo Map de customData (11.6.3.3)", () => {
    const task = new Task(project, "t1", "T1", null,);
    const q = new Query({ project, property: task, attributeId: "x", },);
    q.setCustomData("x", { numerical: 1, },);
    const c = q.dup();
    assertEquals(c.project, project,);
    assertEquals(c.property, task,);
    assertEquals(c.attributeId, "x",);
    assertEquals(c.customData.size, 1,);
    assert(c.customData !== q.customData,);
  });

  it("process resetta resultados antes de reavaliar (11.6.3.4/11.7.1.1)", () => {
    const task = new Task(project, "t1", "T1", null,);
    // `priority` é um atributo de cenário numérico sem `query_*`, cai no
    // fallback de atributo base (effort hoje resolve via query_effort fiel).
    task.setForScenario("priority", 5, 0,);
    const q = new Query(
      { project, property: task, attributeId: "priority", scenarioIdx: 0, },
    );
    q.process();
    assertEquals(q.to_num(), 5,);
    // Atributo inexistente: process resetta numerical/ok.
    q.attributeId = "bogus_attr";
    assertEquals(q.process(), false,);
    assertEquals(q.ok, false,);
  });
});

describe("Query — process (11.7)", () => {
  let project: Project;
  let task: Task;
  beforeEach(() => {
    project = createTestProject(1,);
    task = new Task(project, "t1", "T1", null,);
    task.setForScenario("effort", 5, 0,);
    task.setForScenario("priority", 5, 0,);
  },);

  it("customData tem prioridade sobre atributo (11.7.2.2)", () => {
    const q = new Query({ project, property: task, attributeId: "effort", },);
    q.setCustomData("effort", {
      numerical: 99,
      string: "custom",
      sortable: 99,
    },);
    assert(q.process(),);
    assertEquals(q.to_num(), 99,);
    assertEquals(q.to_s(), "custom",);
  });

  it("fallback para atributo base (11.7.2.5-9)", () => {
    // `priority` (sem `query_*`) confirma a etapa j: atributo base do cenário.
    const q = new Query(
      { project, property: task, attributeId: "priority", scenarioIdx: 0, },
    );
    assert(q.process(),);
    assertEquals(q.to_num(), 5,);
  });

  it("propriedade desconhecida falha (11.7.1.3)", () => {
    const q = new Query({
      project,
      propertyType: "Task",
      propertyId: "nope",
      attributeId: "effort",
    },);
    assertEquals(q.process(), false,);
    assertEquals(q.ok, false,);
    assert(q.errorMessage?.includes("Unknown property",),);
  });

  it("atributo de projeto suportado (11.7.1.4)", () => {
    project.set("name", "Meu Projeto",);
    const q = new Query({ project, attributeId: "name", },);
    assert(q.process(),);
    assertEquals(q.to_s(), "Meu Projeto",);
  });

  it("datas canônicas do projeto mantêm a formatação legada (11.7.1.4)", () => {
    // Sem `timeFormat`, o render segue o formato legítimo de `zonedToStr`
    // (default `%Y-%m-%d-%H:%M-%z`), nunca a string ISO canônica `[UTC]`.
    for (
      const [attributeId, expected,] of [
        ["start", "2026-01-01-00:00-+0000",],
        ["now", "2026-01-01-00:00-+0000",],
        ["end", "2026-12-31-00:00-+0000",],
      ] as const
    ) {
      const q = new Query({ project, attributeId, },);
      assert(q.process(), q.errorMessage ?? "",);
      assertEquals(q.to_s(), expected, attributeId,);
      assert(q.to_sort() instanceof temporal.Instant, attributeId,);
    }

    const custom = new Query({
      project,
      attributeId: "start",
      timeFormat: "%Y/%m/%d",
    },);
    assert(custom.process(), custom.errorMessage ?? "",);
    assertEquals(custom.to_s(), "2026/01/01",);
  });

  it("atributo de projeto não suportado falha (11.7.1.5)", () => {
    const q = new Query({ project, attributeId: "bogus", },);
    assertEquals(q.process(), false,);
  });
});

describe("Query — accessors (11.8)", () => {
  it("to_num/to_s/to_sort/result a partir de customData", () => {
    const project = createTestProject(1,);
    const task = new Task(project, "t1", "T1", null,);
    const q = new Query({ project, property: task, attributeId: "x", },);
    q.setCustomData("x", {
      numerical: 10,
      string: "ten",
      sortable: 10,
    },);
    q.process();
    assertEquals(q.to_num(), 10,);
    assertEquals(q.to_s(), "ten",);
    assertEquals(q.to_sort(), 10,);
    assertEquals(q.result(), 10,);
  });
});

describe("Query — scale + assignList (11.9)", () => {
  it("scaleDuration com unidade fixa (days)", () => {
    const q = new Query({ loadUnit: "days", },);
    assertEquals(q.scaleDuration(2,), "2.00",);
  });
  it("scaleDuration com unidade fixa (hours, factor 24)", () => {
    const q = new Query({ loadUnit: "hours", },);
    assertEquals(q.scaleDuration(2,), "48.00",);
  });
  it("numberFormat custom aplicado", () => {
    const q = new Query({
      loadUnit: "days",
      numberFormat: new RealFormat(["-", "", "", ",", 1,],),
    },);
    assertEquals(q.scaleDuration(2,), "2,0",);
  });
  it("scaleValue auto produz sufixo de unidade", () => {
    const q = new Query({ loadUnit: "shortauto", },);
    const out = q.scaleDuration(3600,);
    assert(/[dhwmqy]$/.test(out,), `unexpected: ${out}`,);
  });

  it("assignList comma (default)", () => {
    const q = new Query({ listType: "comma", },);
    q.assignList(["a", "b",],);
    assertEquals(q.string, "a, b",);
    assertEquals(q.sortable, "a, b",);
    // Ruby: `assignList` também gera o RTI a partir do texto montado (14C.9).
    const rti = q.rti as { to_s(): string } | null;
    assertEquals(rti?.to_s(), "a, b",);
  });
  it("assignList bullets", () => {
    const q = new Query({ listType: "bullets", },);
    q.assignList(["a", "b",],);
    assertEquals(q.string, "* a\n* b\n",);
  });
  it("assignList numbered", () => {
    const q = new Query({ listType: "numbered", },);
    q.assignList(["a", "b",],);
    assertEquals(q.string, "# a\n# b\n",);
  });
});

describe("Query — resolvePropertyId + setCustomData (11.10)", () => {
  let project: Project;
  beforeEach(() => {
    project = createTestProject(1,);
  },);

  it("sem project lança (11.10.1)", () => {
    const q = new Query();
    assertThrows(() => q.resolvePropertyId("Task", "t1",));
  });

  it("dispatch por tipo Task/Resource/Account (11.10.4)", () => {
    const task = new Task(project, "t1", "T1", null,);
    const res = new Resource(project, "r1", "R1", null,);
    const acc = new Account(project, "a1", "A1", null,);
    const q = new Query({ project, },);
    assertEquals(q.resolvePropertyId("Task", "t1",), task,);
    assertEquals(q.resolvePropertyId("Resource", "r1",), res,);
    assertEquals(q.resolvePropertyId("Account", "a1",), acc,);
  });

  it("tipo desconhecido lança (11.10.5)", () => {
    const q = new Query({ project, },);
    assertThrows(() => q.resolvePropertyId("Bogus", "x",));
  });

  it("'!' sobe níveis na árvore (11.10.2/11.10.7)", () => {
    const parent = new Task(project, "p", "P", null,);
    const child = new Task(project, "c", "C", parent,);
    const q = new Query({ project, property: child, },);
    assertEquals(q.resolvePropertyId(null, "!",), parent,);
    assertEquals(q.resolvePropertyId(null, "!!",), null,);
  });

  it("setCustomData registra no map (11.10.9)", () => {
    const q = new Query({ project, },);
    q.setCustomData("k", { string: "v", },);
    assertEquals(q.customData.get("k",), { string: "v", },);
  });
});
