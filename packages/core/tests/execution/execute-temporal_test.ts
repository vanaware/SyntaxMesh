/**
 * Fase 25 (25.7.5) — borda temporal do envelope `execute`.
 *
 * O contrato do envelope (adendo v2.1 §3.2, `types.ts`) exige **dado puro**:
 * structured-cloneável e serializável em JSON, sem instâncias de classe. Após o
 * cutover Temporal, os únicos objetos de data vivos que ainda podem alcançar a
 * borda chegam pelo `config`/`appOptions` do consumidor (dados arbitrários
 * tipados como `Record<string, unknown>`). A borda `execute` precisa
 * normalizá-los em strings ISO antes de devolver o envelope.
 *
 * Teste **vermelho** proposital: sem a serialização de borda (25.7.6), um
 * `ZonedDateTime` no `config` é ecoado vivo — `structuredClone` lança
 * `DataCloneError` e o round-trip JSON degrada o objeto em string, violando a
 * identidade do envelope.
 *
 * @see docs/syntaxmesh/12-migracao-temporal-api.md (regra de ouro das bordas)
 * @see docs/syntaxmesh/fases/fase-24-cli-adendo.md §3.2
 */
import { describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, } from "@std/assert";
import { MessageHandlerInstance, } from "../../src/message-handler.ts";
import { execute, } from "../../src/execution/execute.ts";
import { parseTjDate, } from "../../src/time/temporal.ts";
import type {
  ExecutionRequest,
  ExecutionResult,
} from "../../src/execution/types.ts";
// Efeito colateral: registra as fábricas de conteúdo dos relatórios.
import "../../src/reports/mod.ts";

const MASTER = [
  'project prj "Test" "1.0" 2026-01-01 - 2026-12-31',
  'task t1 "Alpha" {',
  "  start 2026-01-05",
  "  duration 3d",
  "}",
  'taskreport first "Tarefas" stdout {',
  "  formats csv",
  "}",
  "",
].join("\n",);

function request(
  overrides: Partial<ExecutionRequest> = {},
): ExecutionRequest {
  return {
    files: [{ path: "proj.tjp", content: MASTER, },],
    ...overrides,
  };
}

/** Executa limpando o singleton de mensagens (isolamento entre testes). */
async function run(input: ExecutionRequest,): Promise<ExecutionResult> {
  MessageHandlerInstance.instance.reset();
  return await execute(input,);
}

describe("execute — borda temporal do envelope (25.7.5)", () => {
  it("datas ISO de entrada saem como strings ISO, sem objetos vivos", async () => {
    const result = await run(
      request({
        appOptions: {
          endDate: "2026-05-18",
          config: { cutoff: "2026-01-05", },
        },
      },),
    );

    // O eco preserva a string ISO exatamente como entrou.
    assertEquals(result.options.appOptions?.endDate, "2026-05-18",);
    // Envelope é dado puro: structuredClone e round-trip são identidade.
    const cloned = structuredClone(result,);
    assertEquals(cloned.exitCode, result.exitCode,);
    assertEquals(JSON.parse(JSON.stringify(result,),), result,);
  });

  it("serializa objetos Temporal do config em ISO (não vaza objeto vivo)", async () => {
    const cutoff = parseTjDate("2026-05-18", "UTC",);
    const result = await run(
      request({ appOptions: { config: { cutoff, }, }, },),
    );

    // O valor ecoado deve sair como string ISO estável, nunca o objeto vivo.
    const echoed = (result.options.appOptions?.config as Record<
      string,
      unknown
    >)?.cutoff;
    assertEquals(
      typeof echoed,
      "string",
      `config.cutoff vazou como ${typeof echoed} em vez de ISO`,
    );

    // Contrato do envelope: structured-cloneável.
    assert(
      (() => {
        try {
          structuredClone(result,);
          return true;
        } catch {
          return false;
        }
      })(),
      "envelope com Temporal vivo não é structured-cloneável",
    );
  });
});
