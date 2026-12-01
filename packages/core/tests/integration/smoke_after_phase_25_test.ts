/**
 * 25.8.5 — Smoke test pós-Fase 25 (Migração para a Temporal API).
 *
 * Fecha a fase provando que o motor opera inteiramente sobre a Temporal API
 * canônica, sem o `TjTime` público (removido em 25.8.1) e sem mutação global de
 * fuso (removida em 25.8.1/25.8.2):
 *
 *  1. **Barrel público canônico** — `@vanaware/syntaxmesh` (`mod.ts` →
 *     `src/mod.ts` → `time/mod.ts`) expõe as funções da Temporal API
 *     (`parseTjDate`, `formatTemporal`, `instantToZonedDateTime`, `zonedToStr`)
 *     e NÃO exporta mais o símbolo legado `TjTime`.
 *  2. **Construção canônica sem fuso do host** — `parseTjDate` devolve um
 *     `temporal.ZonedDateTime` no fuso IANA explícito, nunca um relógio global.
 *  3. **Pipeline parser → schedule** — um `.tjp` mínimo é parseado e agendado;
 *     `project.now` é `temporal.Instant` e as datas da task agendada são
 *     `temporal.ZonedDateTime` no fuso do projeto (Nada de tipo legado).
 *  4. **Contrato de renderização (RULING 25.8.2)** — `zonedToStr` mantém a
 *     forma de data nativa do TaskJuggler (`%Y-%m-%d-%H:%M[-%z]`), que é o wire
 *     format do export `.tjp` (status/time sheets), preservado deliberadamente.
 *
 * @see docs/syntaxmesh/fases/fase-25-temporal-api-tarefas.md (25.8.5)
 */
import { assert, assertEquals, assertInstanceOf, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import * as core from "../../mod.ts";
import {
  instantToZonedDateTime,
  parseTjDate,
  temporal,
  zonedToStr,
} from "../../src/time/temporal.ts";
import { parseProject, } from "../parser/parse-helper.ts";
import type { Project, } from "../../src/model/project.ts";
import type { Task, } from "../../src/model/task.ts";
import type { TaskScenario, } from "../../src/model/task-scenario.ts";
import type { PropertyTreeNode, } from "../../src/model/property-tree-node.ts";

const MINIMAL_TJP =
  'project prj "Fase 25 Smoke" "1.0" 2026-01-01 - 2026-12-31 {\n' +
  '  timezone "America/New_York"\n' +
  "  now 2026-01-05\n" +
  '  scenario plan "Plan" {\n  }\n' +
  "}\n" +
  'task t1 "Uma" {\n' +
  "  start 2026-01-05\n" +
  "  duration 2d\n" +
  "}\n";

function findTask(project: Project, fullId: string,): Task | null {
  for (const n of project.tasks.toArray() as PropertyTreeNode[]) {
    if (n.fullId === fullId) return n as Task;
  }
  return null;
}

describe("Smoke test after Fase 25 (Temporal API cutover)", () => {
  it("o barrel público expõe a Temporal API e não o TjTime legado", () => {
    for (
      const name of [
        "parseTjDate",
        "formatTemporal",
        "instantToZonedDateTime",
        "zonedToStr",
      ] as const
    ) {
      assertEquals(
        typeof (core as Record<string, unknown>)[name],
        "function",
        `${name} deve ser exportado pelo barrel público`,
      );
    }
    // A fachada pública da Fase 25: o símbolo legado desapareceu.
    assertEquals(
      (core as Record<string, unknown>).TjTime,
      undefined,
      "TjTime não deve mais ser exportado",
    );
  });

  it("parseTjDate constrói um ZonedDateTime no fuso IANA explícito", () => {
    const zdt = parseTjDate("2026-06-15", "America/New_York",);
    assertInstanceOf(zdt, temporal.ZonedDateTime,);
    assertEquals(zdt.timeZoneId, "America/New_York",);
    assertEquals(zdt.toPlainDate().toString(), "2026-06-15",);
  });

  it("parse → schedule produz tipos Temporal canônicos no fuso do projeto", () => {
    const out = parseProject(MINIMAL_TJP,);
    assert(out.threw === null, `parse lançou: ${out.threw?.message}`,);
    assertInstanceOf(out.result, Object,);
    const project = out.result as Project;
    assertEquals(project.timezone, "America/New_York",);
    assertInstanceOf(project.now, temporal.Instant,);

    project.schedule();

    const task = findTask(project, "t1",);
    assert(task !== null, "task t1 ausente após o parse",);
    const scenario = task!.scenarioData(0,) as TaskScenario;
    assertInstanceOf(scenario.start, temporal.ZonedDateTime,);
    assertInstanceOf(scenario.end, temporal.ZonedDateTime,);
    assertEquals(scenario.start!.timeZoneId, "America/New_York",);
  });

  it("zonedToStr mantém a forma de data nativa do TaskJuggler (RULING 25.8.2)", () => {
    const zdt = parseTjDate("2026-01-05-09:00", "America/New_York",);
    const rendered = zonedToStr(zdt,);
    // Wire format `.tjp`: %Y-%m-%d-%H:%M[:%S]-%z (segundos omitidos quando 0).
    // O separador literal `-` precede o offset já assinado (ex. `--0500`).
    assert(
      /^\d{4}-\d{2}-\d{2}-\d{2}:\d{2}(:\d{2})?-[+-]\d{4}$/.test(rendered,),
      `renderização fora do formato TJP nativo: ${rendered}`,
    );
    // A data canônica continua reconstruível a partir do Instant no mesmo fuso.
    assertEquals(
      instantToZonedDateTime(zdt.toInstant(), "America/New_York",).toPlainDate()
        .toString(),
      "2026-01-05",
    );
  });
});
