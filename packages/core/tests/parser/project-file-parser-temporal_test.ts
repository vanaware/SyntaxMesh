/**
 * Fase 25.7.1 — parsing temporal direto no modelo (contexto de fuso explícito).
 *
 * Estas asserções definem o ALVO canônico do parser depois da migração
 * 25.7.2–25.7.4 e, por construção, FALHAM contra o parser legado atual:
 *
 *  1. O scanner legado convertia o token `$DATE` lendo o fuso GLOBAL mutável
 *     (`currentTimeZone`). Isso vazava entre `parseProject`
 *     no mesmo processo: um projeto SEM `timezone` (que deve assumir UTC) herda
 *     o fuso do projeto parseado antes. O parser canônico resolve cada data
 *     contra o fuso EXPLÍCITO do projeto, sem estado global.
 *  2. `markdate` era gravado no modelo como um objeto legado vivo. Depois da
 *     migração deve ser um valor Temporal canônico (`Instant`/`ZonedDateTime`).
 *  3. Um date-time com offset fixo é um instante ABSOLUTO — independe do fuso
 *     do projeto e do fuso do host.
 *
 * Os casos são independentes do fuso do host (fuso explícito ou offset
 * absoluto), então falham/passam pelo mesmo motivo em qualquer máquina.
 *
 * @see docs/syntaxmesh/fases/fase-25-temporal-api-tarefas.md §25.7.1
 */
import { assert, assertEquals, assertInstanceOf, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import { parseProject, } from "./parse-helper.ts";
import { Project, } from "../../src/model/project.ts";
import { temporal, } from "../../src/time/temporal.ts";

/** Instântes absolutos de referência (época em ms — vale p/ Instant e ZonedDateTime). */
const epochMs = (iso: string,): number =>
  temporal.Instant.from(iso,).epochMilliseconds;
/** Lê a época de qualquer valor temporal canônico; `null` se ausente. */
function canonicalEpoch(value: unknown,): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const ms = (value as { epochMilliseconds?: number }).epochMilliseconds;
  return typeof ms === "number" ? ms : null;
}
function parse(text: string,): Project {
  const out = parseProject(text,);
  assert(out.threw === null, `parse lançou: ${out.threw?.message}`,);
  assert(out.result instanceof Project, "resultado não é Project",);
  return out.result as Project;
}

describe("25.7.1 parser temporal — fuso explícito do projeto (sem estado global)", () => {
  // Envenena o fuso GLOBAL com Berlim ANTES de parsear um projeto sem fuso.
  // No parser legado isso contamina o próximo parse; no canônico é impossível.
  const BERLIN_POISON = `project poison "P" "1.0" 2026-01-01 - 2026-12-31 {
  timezone "Europe/Berlin"
}
`;
  const NO_TZ = `project plain "P" "1.0" 2026-01-01 - 2026-12-31 {
  now 2026-06-15
}
`;

  it("aplica o fuso do projeto a uma data simples (Europe/Berlin)", () => {
    const p = parse(`project berlin "B" "1.0" 2026-01-01 - 2026-12-31 {
  timezone "Europe/Berlin"
  now 2026-06-15
}
`,);
    // 2026-06-15T00:00 Berlim (CEST, UTC+2) => 2026-06-14T22:00Z.
    assertEquals(p.now.epochMilliseconds, epochMs("2026-06-14T22:00:00Z",),);
  });

  it("NÃO herda o fuso de um parse anterior: projeto sem fuso é UTC", () => {
    parse(BERLIN_POISON,); // seta currentTimeZone = Europe/Berlin no legado.
    const p = parse(NO_TZ,);
    assertEquals(p.get("timezone",), "UTC", "fuso default deve ser UTC",);
    // Sem vazamento: 2026-06-15T00:00 UTC (não a meia-noite de Berlim).
    assertEquals(p.now.epochMilliseconds, epochMs("2026-06-15T00:00:00Z",),);
    // O intervalo do cabeçalho também não pode vazar o fuso envenenado.
    assertEquals(
      (p.start as { epochMilliseconds: number }).epochMilliseconds,
      epochMs("2026-01-01T00:00:00Z",),
    );
  });

  it("resolve um date-time naive contra o fuso do projeto", () => {
    const p = parse(`project berlin "B" "1.0" 2026-01-01 - 2026-12-31 {
  timezone "Europe/Berlin"
  now 2026-06-15-09:30
}
`,);
    // 2026-06-15T09:30 Berlim (UTC+2) => 07:30Z.
    assertEquals(p.now.epochMilliseconds, epochMs("2026-06-15T07:30:00Z",),);
  });

  it("trata date-time com offset fixo como instante absoluto", () => {
    const p = parse(`project berlin "B" "1.0" 2026-01-01 - 2026-12-31 {
  timezone "Europe/Berlin"
  now 2026-06-20-14:30:00-+0100
}
`,);
    // O offset vence o fuso do projeto: 14:30-+0100 => 13:30Z.
    assertEquals(p.now.epochMilliseconds, epochMs("2026-06-20T13:30:00Z",),);
  });
});

describe("25.7.1 parser temporal — valores canônicos no modelo", () => {
  it("grava markdate como Temporal canônico, instante do offset", () => {
    const p = parse(`project berlin "B" "1.0" 2026-01-01 - 2026-12-31 {
  timezone "Europe/Berlin"
  markdate 2026-06-20-14:30:00-+0100
}
`,);
    const mark = p.get("markdate",);
    assertInstanceOf(mark, temporal.ZonedDateTime,);
    assertEquals(canonicalEpoch(mark,), epochMs("2026-06-20T13:30:00Z",),);
  });
});
