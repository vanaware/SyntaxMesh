/**
 * Lógica pura de comparação de benchmarks (F21¹, 26.11.8/26.11.9).
 *
 * Sem I/O: extrai medições do JSON do `deno bench --json` e detecta
 * regressões relative ao baseline. Mantida pura para ser testável com dados
 * sintéticos (bench_test.ts) e reutilizada pelo runner (compare-run.ts).
 *
 * @see docs/syntaxmesh/fases/fase-21-compatibilidade-qualidade-tarefas.md (26.11)
 */

/**
 * Medição de um bench: nome + tempo médio em ns/iter (menor = mais rápido).
 *
 * `noisePct` é o ruído de medição demonstrado pelo bench (cauda superior do
 * `avg` observada entre sessões completas). Quando presente e maior que o
 * limiar global, eleva o limiar efectivo desse bench: só uma regressão acima do
 * seu próprio ruído conta. Benches estáveis omitem o campo (limiar = global).
 */
export interface BenchMeasurement {
  name: string;
  group?: string;
  avg: number;
  noisePct?: number;
}

/** Regressão: bench atual mais lento que o baseline além do limiar. */
export interface Regression {
  name: string;
  baselineAvg: number;
  currentAvg: number;
  /** Aumento percentual relativo ao baseline (ex.: 50 = +50%). */
  pct: number;
  /** Limiar efectivamente aplicado (máx. do global com o `noisePct` do bench). */
  effectiveThreshold: number;
}

/** Subconjunto do formato `deno bench --json` (version 1) que consumimos. */
export interface DenoBenchJson {
  version: number;
  runtime?: string;
  cpu?: string;
  benches: Array<{
    origin?: string;
    group?: string;
    name: string;
    baseline?: boolean;
    /** Ruído de medição do bench em % (meta-dados, não emitido pelo `deno bench`). */
    noisePct?: number;
    results: Array<{ ok?: { avg: number; n?: number } }>;
  }>;
}

/**
 * Extrai medições (nome + avg ns/iter + ruído) do JSON do `deno bench`. Ignora
 * benches sem resultado `ok` (falha/erro) ou sem `avg` numérico.
 */
export function extractMeasurements(json: DenoBenchJson,): BenchMeasurement[] {
  const out: BenchMeasurement[] = [];
  for (const bench of json.benches) {
    const ok = bench.results[0]?.ok;
    if (!ok || typeof ok.avg !== "number") continue;
    const measurement: BenchMeasurement = {
      name: bench.name,
      group: bench.group,
      avg: ok.avg,
    };
    if (typeof bench.noisePct === "number" && bench.noisePct > 0) {
      measurement.noisePct = bench.noisePct;
    }
    out.push(measurement,);
  }
  return out;
}

/**
 * Detecta regressões: benches cujo `avg` atual excede o baseline em mais que o
 * seu limiar efectivo — `máx(thresholdPct, noisePct do bench)`. O ruído
 * demonstrado de um bench eleva o seu limiar, para que a variação normal da
 * máquina não produza falso-positivos enquanto quebras reais (acima do ruído)
 * continuam a falhar. Benches sem baseline correspondente ou com baseline <= 0
 * são ignorados (não há referência válida para comparar).
 */
export function detectRegressions(
  baseline: BenchMeasurement[],
  current: BenchMeasurement[],
  thresholdPct = 20,
): Regression[] {
  const baseMap = new Map(baseline.map((b,) => [b.name, b,]),);
  const regressions: Regression[] = [];
  for (const cur of current) {
    const base = baseMap.get(cur.name,);
    if (!base || base.avg <= 0) continue;
    const effectiveThreshold = Math.max(thresholdPct, base.noisePct ?? 0,);
    const pct = ((cur.avg - base.avg) / base.avg) * 100;
    if (pct > effectiveThreshold) {
      regressions.push({
        name: cur.name,
        baselineAvg: base.avg,
        currentAvg: cur.avg,
        pct,
        effectiveThreshold,
      },);
    }
  }
  return regressions;
}
