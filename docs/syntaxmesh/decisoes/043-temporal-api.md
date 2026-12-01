# Temporal API Migration (Fase 25)

**Status:** Aceito\
**Data:** 2026-11-28\
**Fase:** 25 — Temporal API Migration\
**Autor(es):** SyntaxMesh

## Contexto

O core ainda usa `TjTime` como facade imutável de segundos de época e espalha
`Date` por timezone, scoreboard, calendário, scheduling, contabilidade, modelo,
relatórios e ferramentas de runtime. A combinação de tempo absoluto, data de
calendário, horário local e duração em um único modelo dificulta o raciocínio
sobre aritmética, fusos e mudanças de horário de verão.

O Deno 2.9.8 já oferece Temporal nativo, mas os artefatos publicados também
precisam de um fallback determinístico em runtimes sem suporte nativo. A
aplicação ainda não teve release oficial; portanto, a quebra da API pública de
tempo é aceita, desde que a sintaxe `.tjp` e o envelope JSON de `execute()` se
mantenham estáveis.

A especificação está em
[`fase-25-temporal-api.md`](../fases/fase-25-temporal-api.md) e o plano executável
em [`fase-25-temporal-api-tarefas.md`](../fases/fase-25-temporal-api-tarefas.md).

## Decisão

### 1. Runtime e seleção de implementação

- Deno é o runtime obrigatório e testado da Fase 25.
- Node e Bun são alvos de compatibilidade desejáveis, mas não são executados nem
  usados como critério de aceite.
- `packages/core/src/time/temporal.ts` é o único ponto de seleção entre
  `globalThis.Temporal` e `@js-temporal/polyfill@0.5.1`.
- O fallback é importado sem mutar `globalThis.Temporal`.
- Nenhum módulo de domínio importa o polyfill diretamente.
- O adapter não depende de DOM, filesystem, Node ou APIs específicas do Deno.
- A paridade nativo/fallback deve ser comprovada em Deno e no bundle web.

### 2. Propriedade dos tipos temporais

| Conceito                               | Tipo canônico                      |
| -------------------------------------- | ---------------------------------- |
| Instante absoluto e timestamp corrente | `Temporal.Instant`                 |
| Data/hora do projeto, task e cenário   | `Temporal.ZonedDateTime`           |
| Data de calendário, feriado e leave    | `Temporal.PlainDate`               |
| Intervalo de horário de trabalho       | `Temporal.PlainTime`               |
| Esforço, duração e length              | `Temporal.Duration`                |
| Limites de scoreboard e intervalos     | `Temporal.Instant`                 |
| Entrada com offset fixo                | Convertida para `Temporal.Instant` |

Os intervalos são meio-abertos, `[start, end)`. Segundos numéricos e milissegundos
de época só podem existir em fronteiras explícitas de scheduling, debugging,
relatório ou compatibilidade externa.

### 3. Timezone e DST

- O timezone do projeto é explícito; quando omitido, o padrão determinístico é
  `UTC`.
- O timezone do host nunca é consultado.
- Entrada sem timezone usa o timezone do projeto.
- Entrada somente com data vira meia-noite no timezone do projeto.
- Offset fixo, como `-0300`, representa um instante absoluto.
- Horas inexistentes avançam conforme `disambiguation: "compatible"`.
- Horas ambíguas escolhem o offset anterior conforme
  `disambiguation: "compatible"` e `offset: "prefer"`.
- Troca de timezone em estado global de módulo é proibida; o contexto é passado
  explicitamente ou por um objeto imutável de projeto.

### 4. Durações e aritmética de calendário

- Dias, horas, minutos e segundos são unidades exatas de duração.
- Meses e anos são unidades de calendário e não podem virar milissegundos fixos.
- Todo `Duration.total()` com meses ou anos informa `relativeTo`.
- O `relativeTo` usa o início da task, depois o início do projeto; sem ambos, a
  conversão lança `TjArgumentError`.
- A aritmética Temporal não substitui as regras de calendário, working hours,
  leave ou distribuição de trabalho do scheduler.

### 5. Corte de API e serialização

- `TjTime` é removido dos exports públicos e dos consumidores internos até o
  fecho da Fase 25.
- `TjArgumentError` passa a pertencer a um módulo estável fora de `tj-time.ts`
  antes da remoção da facade.
- Assinaturas públicas de domínio usam os tipos canônicos acima.
- A sintaxe `.tjp` não muda.
- O contrato de `execute()` continua sendo JSON; datas usam strings ISO estáveis
  nos limites existentes.
- Objetos Temporal nunca atravessam uma fronteira JSON.
- Não é necessário guia público de migração porque a aplicação não teve release
  oficial.

### 6. Política de goldens e divergências

- O comportamento Temporal corrigido é o único comportamento suportado nos
  métodos migrados.
- Goldens, snapshots e benchmarks atuais são preservados como baseline de
  auditoria antes da regeneração.
- O `tj3` Ruby continua sendo o baseline legado, mas não gera expectativas
  corrigidas de Temporal.
- Fixtures temporais corrigidos contêm casos explícitos e revisados.
- Toda mudança de golden é classificada como correção Temporal esperada ou
  regressão não intencional.
- Divergências aceitas são registradas em
  `packages/core/tests/golden/known-divergences.json` e
  `packages/cli/tests/golden/known-divergences.json`, com entrada, saída antiga,
  saída nova e justificativa.
- Regeneração ampla de snapshots sem revisão do diff é proibida.
- A política de compatibilidade não temporal do ADR 013 permanece válida.

### 7. Migração e verificação

- A migração ocorre por fatias verticais, com teste direcionado antes de cada
  mudança de comportamento de produção.
- Adapters temporários só permanecem até a migração dos consumidores
  dependentes.
- Novos testes usam `@std/testing/bdd` e `@std/assert`.
- Cada tarefa registra comando, resultado e evidência no plano da Fase 25.
- O fecho exige `deno task tests`, `deno task bench:compare`,
  `deno task check:web-bundle` e o smoke da Fase 25.

## Alternativas rejeitadas

- **Manter `TjTime` como camada pública deprecated:** preservaria a ambiguidade
  entre instante, calendário e duração que a migração pretende remover.
- **Continuar com `Date` e milissegundos de época:** espalharia timezone do host,
  DST e aritmética de calendário por vários módulos.
- **Múltiplos seletores native/polyfill:** permitiria importações diretas e
  comportamento divergente entre pacotes.
- **Preservar bugs temporais do Ruby:** conflitaria com a política de
  comportamento Temporal corrigido.
- **Executar Node e Bun como gates:** essa execução não faz parte do aceite
  escolhido pelo usuário.
- **Regenerar goldens corrigidos a partir do Ruby:** importaria justamente o
  comportamento legado que está sendo substituído.

## Consequências

### Positivas

- Contratos temporais explícitos e verificáveis em todo o core.
- DST e calendário determinísticos, independentes do timezone do host.
- Uma única fronteira de runtime para nativo e fallback.
- Serialização JSON e sintaxe `.tjp` preservadas.
- Divergências temporais auditáveis, sem regeneração silenciosa.

### Negativas / Riscos

- Quebra ampla de assinaturas públicas e fixtures.
- O fallback é mais lento que o Temporal nativo.
- O polyfill aumenta o tamanho do bundle em artefatos sem suporte nativo.
- Mudanças de calendário podem alterar goldens de scheduling, finanças e
  relatórios.

### Mitigações

- Migração por fatias verticais com gates locais.
- Fast path nativo e orçamentos de performance medidos no spike.
- Revisão obrigatória de cada golden alterado.
- Registro explícito de divergências e testes de paridade.
- Remoção dos adapters temporários no fecho da fase.

## Evidência de runtime e baseline

A evidência foi capturada em 2026-11-28 com Deno 2.9.8 e
`@js-temporal/polyfill@0.5.1`:

- Baseline: 993 testes, 8118 steps, 0 falhas; 13 benchmarks; 41 hashes de
  goldens/snapshots/benchmarks preservados.
- Paridade: leap day, DST gap, DST fold, offset fixo e `Duration.total()` com
  `relativeTo` produziram resultados idênticos em nativo e fallback.
- `globalThis.Temporal` permaneceu inalterado nos probes Deno e web.
- Medianas nativo/fallback para parsing, offset, parts e duração:
  `0.002390/0.036953`, `0.002401/0.037412`, `0.003996/0.078353` e
  `0.001404/0.014303` ms por operação.
- Orçamentos aceitos para o spike: `0.05`, `0.05`, `0.12` e `0.025` ms por
  operação, respectivamente.
- Probe web: 273547 bytes, um seletor Temporal, zero violações de pureza.
- Bundles web do repositório: extensão 3068 kB, servidor 2480 kB, zero violações
  de pureza.

Os arquivos de evidência estão registrados na seção **Evidence Register** do
plano da Fase 25.

## Relação com outros ADRs

- O ADR 043 substitui as decisões de representação temporal do ADR 012.
- O ADR 043 substitui apenas a política de branches temporais do ADR 013; o
  restante da compatibilidade Ruby continua governado pelo ADR 013.
- O ADR 042 continua válido para a estratégia de validação não temporal.

---

**Status:** Aceito\
**Data:** 2026-11-28\
**Autor(es):** SyntaxMesh
