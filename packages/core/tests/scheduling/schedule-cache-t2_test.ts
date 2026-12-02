/**
 * Fase-25 perf T2 — cache de escopo de agendamento (`TaskScenario#_scheduleCache`).
 *
 * O hoisting memoiza os atributos invariantes ao agendamento
 * (`effort`/`length`/`duration`/`projectionmode`/`allocate`) num único objecto
 * por `schedule()`. O contrato é paridade byte-idêntica: os acessores
 * (`cachedEffort`, etc.) DEVEM devolver exatamente o valor que uma leitura viva
 * `a(...)` daria. A paridade global já é coberta pelos goldens do Gantt; estes
 * testes visam o MECANISMO do cache, com três garantias específicas:
 *
 *  1. Caminho populado: um cenário de booking com esforço atravessa o loop de
 *     slots lendo pelo cache e reserva o esforço completo (correcto).
 *  2. Isolamento por cenário: cada `TaskScenario` tem o SEU cache. Duas tarefas
 *     irmãs com esforços DIFERENTES, agendadas no mesmo `project.schedule()`,
 *     têm de concluir cada uma com o SEU esforço — um cache partilhado/estático
 *     ou um valor que "vazasse" entre instâncias falharia aqui.
 *  3. Fallback sem execução: fora de `schedule()` o cache é `null`; os acessores
 *     caem para a leitura viva. `limitsOk()` (que lê `cachedAllocate()`) é
 *     chamado com um índice explícito, SEM agendar, e tem de se comportar como
 *     a leitura directa de `a("allocate")` — sem lançar.
 */
import { beforeEach, describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, } from "@std/assert";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import { Task, } from "../../src/model/task.ts";
import { Resource, } from "../../src/model/resource.ts";
import { Allocation, } from "../../src/scheduling/allocation.ts";
import { MessageHandlerInstance, } from "../../src/message-handler.ts";
import type { Project, } from "../../src/model/project.ts";
import type { TaskScenario, } from "../../src/model/task-scenario.ts";
import { parseTjDate, type ZonedDateTime, } from "../../src/time/temporal.ts";

const D = (s: string,): ZonedDateTime => parseTjDate(s, "UTC",);

/** Constrói uma tarefa de esforço com `allocate`, pronta para agendar. */
function allocate(task: Task, hours: number, resources: Resource[],): void {
  task.setForScenario("effort", hours, 0,);
  task.setForScenario("start", D("2026-01-01",), 0,);
  task.setForScenario("allocate", [new Allocation(resources,),], 0,);
}

/** Lê o `_scheduleCache` privado para verificar o MECANISMO (acoplamento intencional). */
function peekCache(ts: TaskScenario,): { effort?: number } | null {
  return (ts as unknown as { _scheduleCache: { effort?: number } | null })
    ._scheduleCache;
}

Deno.env.set("TZ", "UTC",);

describe("T2 — cache de escopo de agendamento (TaskScenario#_scheduleCache)", () => {
  beforeEach(() => {
    MessageHandlerInstance.instance.messages.length = 0;
    MessageHandlerInstance.instance.errors = 0;
  },);

  it("caminho populado reserva o esforço completo através do cache", () => {
    const project: Project = createTestProject(1,);
    const r1 = new Resource(project, "r1", "R1", null,);
    const t1 = new Task(project, "t1", "T1", null,);
    allocate(t1, 8, [r1,],);

    assert(project.schedule(), "schedule() deve retornar true",);

    const ts = t1.scenarioData(0,) as TaskScenario;
    assertEquals(
      ts.doneEffort(),
      8,
      "esforço total reservado via cachedEffort",
    );
    // O cache foi efectivamente POPULADO (não caiu para leitura viva no loop).
    assertEquals(
      peekCache(ts,)?.effort,
      8,
      "cache guardou o esforço correcto durante o schedule",
    );
  });

  it("isolamento por cenário: tarefas irmãs mantêm os SEUS esforços", () => {
    const project: Project = createTestProject(1,);
    const ra = new Resource(project, "ra", "RA", null,);
    const rb = new Resource(project, "rb", "RB", null,);
    const tSmall = new Task(project, "ts", "T-small", null,);
    const tBig = new Task(project, "tb", "T-big", null,);
    // Recursos separados → sem contentão; só o esforço distingue as tarefas.
    allocate(tSmall, 4, [ra,],);
    allocate(tBig, 8, [rb,],);

    assert(project.schedule(), "schedule() deve retornar true",);

    const tsSmall = tSmall.scenarioData(0,) as TaskScenario;
    const tsBig = tBig.scenarioData(0,) as TaskScenario;
    // Cada cache é por-instância: um leak partilhado igualaria os dois.
    assertEquals(tsSmall.doneEffort(), 4, "tarefa pequena conclui 4h",);
    assertEquals(tsBig.doneEffort(), 8, "tarefa grande conclui 8h",);
    assertEquals(peekCache(tsSmall,)?.effort, 4, "cache pequeno é 4",);
    assertEquals(peekCache(tsBig,)?.effort, 8, "cache grande é 8",);
    // caches são objectos distintos (não a mesma referência).
    assert(
      peekCache(tsSmall,) !== peekCache(tsBig,),
      "cada TaskScenario tem o seu próprio cache",
    );
  });

  it("fallback sem execução: limitsOk lê vivo quando o cache é null", () => {
    const project: Project = createTestProject(1,);
    const r1 = new Resource(project, "r1", "R1", null,);
    const t1 = new Task(project, "t1", "T1", null,);
    allocate(t1, 8, [r1,],);

    const ts = t1.scenarioData(0,) as TaskScenario;
    // SEM project.schedule(): _scheduleCache continua null → acessor cai para a().
    assertEquals(
      peekCache(ts,),
      null,
      "antes de schedule() não há cache activo",
    );

    // limitsOk consome cachedAllocate(); com cache null deve usar a leitura viva
    // de a("allocate") e devolver um booleano sem lançar (recurso sem limites → ok).
    const ok = ts.limitsOk(0, r1,);
    assertEquals(
      typeof ok,
      "boolean",
      "limitsOk devolve booleano no fallback",
    );
    assert(ok, "sem agendamento, limites do slot 0 estão ok via leitura viva",);

    // A mesma leitura viva usada pelo fallback é a que o teste observa directamente.
    const liveAllocate = ts.a("allocate",) as Allocation[];
    assertEquals(
      liveAllocate.length,
      1,
      "allocate vivo tem 1 alocação (fonte do fallback)",
    );
    assertEquals(
      ts.limitsOk(0, r1,),
      ok,
      "fallback é determinístico: mesma chamada, mesmo resultado",
    );
  });
});
