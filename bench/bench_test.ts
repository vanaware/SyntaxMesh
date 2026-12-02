/**
 * Testes do gate de benchmarks (F21¹, 26.11.9/26.11.10).
 *
 * Valida o baseline commitado e a lógica pura de regressão (compare.ts) com
 * dados sintéticos — sem rodar os benches reais (lentos/ruidosos) no gate de
 * testes. A medição real fica a cargo de `deno task bench:compare`.
 *
 * @see docs/syntaxmesh/fases/fase-21-compatibilidade-qualidade-tarefas.md (26.11)
 */
import { assert, assertEquals, } from "@std/assert";
import { describe, it, } from "@std/testing/bdd";
import {
  type BenchMeasurement,
  type DenoBenchJson,
  detectRegressions,
  extractMeasurements,
} from "./compare.ts";

describe("bench baseline (26.11.10)", () => {
  it("baseline.json existe, é válido e tem >= 10 benches", async () => {
    const url = new URL("./baseline.json", import.meta.url,);
    const json = JSON.parse(await Deno.readTextFile(url,),) as DenoBenchJson;
    assertEquals(json.version, 1,);
    const measurements = extractMeasurements(json,);
    assert(
      measurements.length >= 10,
      `esperava >= 10 benches, veio ${measurements.length}`,
    );
    for (const bench of measurements) {
      assert(bench.name.length > 0, "bench sem nome",);
      assert(bench.avg > 0, `avg inválido em ${bench.name}`,);
    }
  });

  it("sem regressão quando current == baseline (dados reais)", async () => {
    const url = new URL("./baseline.json", import.meta.url,);
    const json = JSON.parse(await Deno.readTextFile(url,),) as DenoBenchJson;
    const baseline = extractMeasurements(json,);
    assertEquals(detectRegressions(baseline, baseline,), [],);
  });
});

describe("bench regression gate (26.11.9)", () => {
  const baseline: BenchMeasurement[] = [
    { name: "parse_100", avg: 100, },
    { name: "schedule_1000", avg: 200, },
  ];

  it("detecta regressão > 20% e respeita o limiar", () => {
    // +50% em parse_100 → regressão; schedule_1000 inalterado.
    const slow: BenchMeasurement[] = [
      { name: "parse_100", avg: 150, },
      { name: "schedule_1000", avg: 200, },
    ];
    const regs = detectRegressions(baseline, slow, 20,);
    assertEquals(regs.length, 1,);
    assertEquals(regs[0]!.name, "parse_100",);
    assertEquals(regs[0]!.pct, 50,);

    // Exatamente +20% NÃO é regressão (limiar estrito).
    const edge: BenchMeasurement[] = [
      { name: "parse_100", avg: 120, },
      { name: "schedule_1000", avg: 200, },
    ];
    assertEquals(detectRegressions(baseline, edge, 20,), [],);

    // Melhoria (avg menor) nunca é regressão.
    const fast: BenchMeasurement[] = [
      { name: "parse_100", avg: 50, },
      { name: "schedule_1000", avg: 100, },
    ];
    assertEquals(detectRegressions(baseline, fast, 20,), [],);
  });
});

describe("bench noise-aware gate (gate-hygiene)", () => {
  const baseline: BenchMeasurement[] = [
    { name: "stable", avg: 1000, },
    { name: "noisy", avg: 300, noisePct: 60, },
  ];

  it("eleva o limiar pelo ruído demonstrado (falso-positivo evitado)", () => {
    // +50% num bench com ruído de 60% está DENTRO do ruído → não falha.
    const current: BenchMeasurement[] = [
      { name: "stable", avg: 1000, },
      { name: "noisy", avg: 450, },
    ];
    assertEquals(detectRegressions(baseline, current, 20,), [],);
  });

  it("falha regressão real acima do ruído do bench", () => {
    // +133% > ruído de 60% → regressão reportada com limiar efectivo 60.
    const current: BenchMeasurement[] = [
      { name: "stable", avg: 1000, },
      { name: "noisy", avg: 700, },
    ];
    const regs = detectRegressions(baseline, current, 20,);
    assertEquals(regs.length, 1,);
    assertEquals(regs[0]!.name, "noisy",);
    assertEquals(regs[0]!.effectiveThreshold, 60,);
  });

  it("bench estável sem noisePct mantém o limiar global", () => {
    // +30% > 20% num bench sem ruído declarado → falha.
    const current: BenchMeasurement[] = [
      { name: "stable", avg: 1300, },
      { name: "noisy", avg: 300, },
    ];
    const regs = detectRegressions(baseline, current, 20,);
    assertEquals(regs.length, 1,);
    assertEquals(regs[0]!.name, "stable",);
    assertEquals(regs[0]!.effectiveThreshold, 20,);
  });

  it("extractMeasurements lê noisePct quando presente", () => {
    const json: DenoBenchJson = {
      version: 1,
      benches: [
        {
          name: "a",
          noisePct: 50,
          results: [{ ok: { avg: 100, n: 5, }, },],
        },
        { name: "b", results: [{ ok: { avg: 200, n: 5, }, },], },
      ],
    };
    const m = extractMeasurements(json,);
    assertEquals(m[0]!.noisePct, 50,);
    assertEquals(m[1]!.noisePct, undefined,);
  });

  it("baseline commitado só afrouxa os benches µs ruidosos conhecidos", async () => {
    const url = new URL("./baseline.json", import.meta.url,);
    const json = JSON.parse(await Deno.readTextFile(url,),) as DenoBenchJson;
    const loosened = extractMeasurements(json,)
      .filter((b,) => (b.noisePct ?? 0) > 0)
      .map((b,) => b.name);
    // Nenhum bench temporal (schedule/query/parse/report/lsp/gantt) deve
    // ter limiar elevado: o ruído elevado é exclusividade dos µs-benches.
    assertEquals(
      loosened.every((n,) => n.startsWith("richtext",)),
      true,
      `esperava apenas richtext_* afrouxados, veio ${loosened.join(", ",)}`,
    );
  });
});
