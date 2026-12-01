/**
 * Testes BDD de `LogicalFunction` (Fase 11.3).
 *
 * Cobre estrutura, aridade, sufixo `_` (inverte property/scopeProperty) e as
 * funções avaliáveis contra o modelo real. `hasalert` foi completado na
 * 16.18 (Fase 16) sobre `Journal.currentEntries`.
 */
import { beforeEach, describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, } from "@std/assert";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import { Project, } from "../../src/model/project.ts";
import { Task, } from "../../src/model/task.ts";
import { Resource, } from "../../src/model/resource.ts";
import {
  FUNCTIONS,
  FUNCTIONS_RUBY,
  LogicalFunction,
} from "../../src/logic/logical-function.ts";
import { LogicalExpression, } from "../../src/logic/logical-expression.ts";
import { LogicalOperation, } from "../../src/logic/logical-operation.ts";
import { Query, } from "../../src/query/query.ts";
import { JournalEntry, } from "../../src/model/journal.ts";
import {
  instantToZonedDateTime,
  temporal,
  type ZonedDateTime,
} from "../../src/time/temporal.ts";

/** Avalia uma função contra um `Query` com property/scopeProperty dados. */
function evalFn(
  fn: LogicalFunction,
  project: Project,
  opts: {
    property?: Task | Resource | null;
    scope?: Task | Resource | null;
    start?: ZonedDateTime;
    end?: ZonedDateTime;
  },
): unknown {
  const expr = new LogicalExpression(new LogicalOperation(fn,),);
  expr.query = new Query({
    project,
    property: opts.property ?? null,
    scopeProperty: opts.scope ?? null,
    // Período padrão = ano do fixture (16.18: `hasalert` precisa do período).
    start: opts.start ?? instantToZonedDateTime(
      temporal.Instant.from("2026-01-01T00:00:00Z",),
      project.timezone,
    ),
    end: opts.end ?? instantToZonedDateTime(
      temporal.Instant.from("2026-12-31T00:00:00Z",),
      project.timezone,
    ),
  },);
  return fn.eval(expr,);
}

describe("LogicalFunction", () => {
  describe("estrutura e aridade (11.3.1)", () => {
    it("FUNCTIONS_RUBY tem as 14 fiéis do TaskJuggler 3.8.4", () => {
      assertEquals(FUNCTIONS_RUBY.size, 14,);
    });

    it("FUNCTIONS unificado é superconjunto das fiéis (port + extensões)", () => {
      // Toda função Ruby está no map unificado com a mesma aridade.
      for (const [name, arity,] of FUNCTIONS_RUBY) {
        assertEquals(FUNCTIONS.get(name,), arity,);
      }
      // E inclui as extensões do Complemento Fase 11.
      assert(FUNCTIONS.size > FUNCTIONS_RUBY.size,);
      assertEquals(FUNCTIONS.get("isparentof",), 1,);
    });

    it("sem sufixo: name = opnd, invertProperties false", () => {
      const fn = new LogicalFunction("isleaf",);
      assertEquals(fn.name, "isleaf",);
      assertEquals(fn.invertProperties, false,);
    });

    it("com sufixo _: name sem _, invertProperties true", () => {
      const fn = new LogicalFunction("isleaf_",);
      assertEquals(fn.name, "isleaf",);
      assertEquals(fn.invertProperties, true,);
    });

    it("setArguments registra sem validação", () => {
      const fn = new LogicalFunction("ischildof",);
      fn.setArguments(["p",],);
      assertEquals(fn.arguments, ["p",],);
    });

    it("setArgumentsAndCheck aceita aridade correta", () => {
      const fn = new LogicalFunction("isleaf",);
      assertEquals(fn.setArgumentsAndCheck([],), null,);
    });

    it("setArgumentsAndCheck rejeita função desconhecida", () => {
      const fn = new LogicalFunction("bogus",);
      const res = fn.setArgumentsAndCheck([],);
      assertEquals(res?.[0], "unknown_function",);
    });

    it("setArgumentsAndCheck rejeita aridade errada", () => {
      const fn = new LogicalFunction("ischildof",);
      const res = fn.setArgumentsAndCheck([],);
      assertEquals(res?.[0], "wrong_no_func_arguments",);
    });

    it("to_s/toString mostra nome e args", () => {
      const fn = new LogicalFunction("ischildof",);
      fn.setArguments(["p",],);
      assertEquals(fn.to_s(), "ischildof(p)",);
      assertEquals(fn.toString(), "ischildof(p)",);
    });
  });

  describe("funções contra o modelo (11.3.3)", () => {
    let project: Project;
    let task: Task;
    let resource: Resource;

    beforeEach(() => {
      project = createTestProject(1,);
      task = new Task(project, "t1", "T1", null,);
      resource = new Resource(project, "r1", "R1", null,);
    },);

    it("istask: true para Task", () => {
      const fn = new LogicalFunction("istask",);
      fn.setArguments([],);
      assertEquals(evalFn(fn, project, { property: task, },), true,);
    });
    it("istask: false para Resource", () => {
      const fn = new LogicalFunction("istask",);
      fn.setArguments([],);
      assertEquals(evalFn(fn, project, { property: resource, },), false,);
    });

    it("isresource: true para Resource", () => {
      const fn = new LogicalFunction("isresource",);
      fn.setArguments([],);
      assertEquals(evalFn(fn, project, { property: resource, },), true,);
    });

    it("isleaf: true para folha, false com filho", () => {
      const fn = new LogicalFunction("isleaf",);
      fn.setArguments([],);
      assertEquals(evalFn(fn, project, { property: task, },), true,);
      new Task(project, "child", "Child", task,);
      assertEquals(evalFn(fn, project, { property: task, },), false,);
    });

    it("treelevel: raiz = 1, filho = 2", () => {
      const child = new Task(project, "c1", "C1", task,);
      const fn = new LogicalFunction("treelevel",);
      fn.setArguments([],);
      assertEquals(evalFn(fn, project, { property: task, },), 1,);
      assertEquals(evalFn(fn, project, { property: child, },), 2,);
    });

    it("ischildof: verdadeiro quando ancestor é o pai", () => {
      const child = new Task(project, "c1", "C1", task,);
      const fn = new LogicalFunction("ischildof",);
      fn.setArguments(["t1",],);
      assertEquals(evalFn(fn, project, { property: child, },), true,);
    });
    it("ischildof: falso para id inexistente", () => {
      const fn = new LogicalFunction("ischildof",);
      fn.setArguments(["nope",],);
      assertEquals(evalFn(fn, project, { property: task, },), false,);
    });

    it("sufixo _ usa scopeProperty (istask_)", () => {
      const fn = new LogicalFunction("istask_",);
      fn.setArguments([],);
      // property null, scope = task → com inversão, property efetivo é scope.
      assertEquals(
        evalFn(fn, project, { property: resource, scope: task, },),
        true,
      );
    });

    it("hasalert: falso sem entradas no journal (16.18)", () => {
      const fn = new LogicalFunction("hasalert",);
      fn.setArguments([1,],);
      assertEquals(evalFn(fn, project, { property: task, },), false,);
    });

    it("hasalert: verdadeiro com entrada de nível >= ao argumento", () => {
      const entry = new JournalEntry(
        project.journal,
        temporal.ZonedDateTime.from("2026-01-10T00:00:00Z[UTC]",),
        "marco",
        task,
      );
      entry.alertLevel = 1;
      const fn = new LogicalFunction("hasalert",);
      fn.setArguments([1,],);
      assertEquals(evalFn(fn, project, { property: task, },), true,);
    });

    it("hasalert: falso quando o nível é menor que o argumento", () => {
      const entry = new JournalEntry(
        project.journal,
        temporal.ZonedDateTime.from("2026-01-10T00:00:00Z[UTC]",),
        "marco",
        task,
      );
      entry.alertLevel = 0;
      const fn = new LogicalFunction("hasalert",);
      fn.setArguments([1,],);
      assertEquals(evalFn(fn, project, { property: task, },), false,);
    });

    it("hasalert: falso quando a entrada está fora do período da query", () => {
      const entry = new JournalEntry(
        project.journal,
        temporal.ZonedDateTime.from("2025-06-01T00:00:00Z[UTC]",),
        "antigo",
        task,
      );
      entry.alertLevel = 2;
      const fn = new LogicalFunction("hasalert",);
      fn.setArguments([1,],);
      assertEquals(evalFn(fn, project, { property: task, },), false,);
    });
  });

  describe("contratos temporais (25.4.15)", () => {
    it("startsafter compara datas de cenário e argumento ZonedDateTime", () => {
      const project = createTestProject(1,);
      project.set("timezone", "America/New_York",);
      const task = new Task(project, "t1", "T1", null,);
      task.setForScenario(
        "start",
        temporal.ZonedDateTime.from(
          "2026-03-01T00:00:00-05:00[America/New_York]",
        ),
        0,
      );
      const fn = new LogicalFunction("startsafter",);
      fn.setArguments([
        "t1",
        temporal.ZonedDateTime.from(
          "2026-01-15T00:00:00-05:00[America/New_York]",
        ),
      ],);
      assertEquals(evalFn(fn, project, { property: task, },), true,);
    });

    it("interpreta string de data no timezone do projeto", () => {
      const project = createTestProject(1,);
      project.set("timezone", "America/New_York",);
      const task = new Task(project, "t1", "T1", null,);
      task.setForScenario(
        "start",
        temporal.ZonedDateTime.from(
          "2025-12-31T23:00:00-05:00[America/New_York]",
        ),
        0,
      );
      const after = new LogicalFunction("startsafter",);
      after.setArguments(["t1", "2026-01-01",],);
      assertEquals(evalFn(after, project, { property: task, },), false,);
      const before = new LogicalFunction("startsbefore",);
      before.setArguments(["t1", "2026-01-01",],);
      assertEquals(evalFn(before, project, { property: task, },), true,);
    });

    it("normaliza argumento Instant para o timezone do projeto", () => {
      const project = createTestProject(1,);
      project.set("timezone", "America/New_York",);
      const task = new Task(project, "t1", "T1", null,);
      task.setForScenario(
        "start",
        temporal.ZonedDateTime.from(
          "2026-03-01T00:00:00-05:00[America/New_York]",
        ),
        0,
      );
      const fn = new LogicalFunction("startsafter",);
      fn.setArguments(["t1", temporal.Instant.from("2026-01-15T05:00:00Z",),],);
      assertEquals(evalFn(fn, project, { property: task, },), true,);
    });

    it("hasassignment usa overlap Temporal com datas de cenário canônicas", () => {
      const project = createTestProject(1,);
      const task = new Task(project, "t1", "T1", null,);
      const resource = new Resource(project, "r1", "R1", null,);
      task.setForScenario("assignedresources", [resource,], 0,);
      task.setForScenario(
        "start",
        temporal.ZonedDateTime.from("2026-02-01T00:00:00Z[UTC]",),
        0,
      );
      task.setForScenario(
        "end",
        temporal.ZonedDateTime.from("2026-02-10T00:00:00Z[UTC]",),
        0,
      );
      const fn = new LogicalFunction("hasassignment",);
      fn.setArguments([
        "r1",
        temporal.ZonedDateTime.from("2026-02-05T00:00:00Z[UTC]",),
        temporal.ZonedDateTime.from("2026-03-01T00:00:00Z[UTC]",),
      ],);
      assertEquals(evalFn(fn, project, { property: task, },), true,);
    });

    it("isongoing compara janelas da query e datas da tarefa como Temporal", () => {
      const project = createTestProject(1,);
      const task = new Task(project, "t1", "T1", null,);
      task.setForScenario(
        "start",
        temporal.ZonedDateTime.from("2026-02-01T00:00:00Z[UTC]",),
        0,
      );
      task.setForScenario(
        "end",
        temporal.ZonedDateTime.from("2026-02-10T00:00:00Z[UTC]",),
        0,
      );
      const fn = new LogicalFunction("isongoing",);
      fn.setArguments(["plan",],);
      assertEquals(
        evalFn(fn, project, {
          property: task,
          start: temporal.ZonedDateTime.from("2026-02-05T00:00:00Z[UTC]",),
          end: temporal.ZonedDateTime.from("2026-03-01T00:00:00Z[UTC]",),
        },),
        true,
      );
    });
  });
});
