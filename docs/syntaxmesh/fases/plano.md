## Ordem de execução (diretriz do usuário — 2026-11-03; atualizada em 2026-11-28)

Após a Fase 15 (✅ — Gantt HTML+CSS, 2026-11-03), as fases pendentes
executam nesta ordem:

```
16 → 17 → 18 → 23 → 24 → 25 → 21 (1ª onda) → 22 → 21 (2ª onda) → 19 → 20 → 21 (3ª onda)
```

- **Fase 23 (template)** antes da 24 e da 22: a keyword `template` já nasce
  coberta pela CLI e pela grammar da extensão.
- **Fase 24 (CLI)** antes da 21: a CLI `syntaxmesh` vira o **harness** dos
  testes de compatibilidade — a 21 não constrói runner próprio.
- **Fase 25 (Temporal API)** depois da 24 e antes da 21¹: migra o domínio de
  `Date`/`TjTime` para tipos Temporal antes do congelamento definitivo dos
  resultados de compatibilidade. A 21¹ e a F22 foram entregues antecipadamente;
  após a 25, os goldens, snapshots e benchmarks afetados devem ser revalidados.
- **Fase 21 executa em 3 ondas** (reescopo; detalhes em
  `fase-21-compatibilidade-qualidade.md` §0):
  - **1ª onda (após as Fases 24 e 25, antes da 22):** golden de fidelidade ao `tj3` real
    do **motor** rodando as fixtures **através da CLI da Fase 24**; corpus, AST-
    equivalence i18n, snapshots, benchmarks e divergências conhecidas.
  - **2ª onda (após a 22):** o suite é adaptado para testar a **extensão VS
    Code** (`lsp-core`, servidor LSP, grammar, empacotamento `.vsix`).
    **✅ CONCLUÍDA 2026-11-15** (adendo 26.29–26.33, *headless-first*; gate 943
    passed). **Adendo 26.34 ✅ (2026-11-15):** com VS Code Insiders 1.147 na
    máquina, as 3 âncoras runtime desktop resolvidas (Test Runner de
    LSP/comandos/trust + instalação limpa do `.vsix`; driver `test:runtime`);
    vscode.dev segue diferido com âncora (exige sessão de navegador).
  - **3ª onda (após a 20):** o suite é adaptado para testar a **PWA + UI**
    (cross-browser, acessibilidade, Lighthouse, CSP, build de produção) e
    conclui o release.
- **Fases 19 e 20 por último:** storage e UI consomem motor já validado e a
  extensão pronta.

---

### FASE 1 — Fundação e Workspace Deno

**Objetivo:** Esqueleto do monorepo, quality pipeline, ADRs.

**Referências TJ:** nenhuma (infraestrutura pura).

**Subfases:**
- 1.1 — `deno.jsonc` raiz com workspace, catalog, imports, tasks (`test`, `lint`, `fmt`, `check`).
- 1.2 — Criar packages: `core`, `parser`, `report`, `storage`, `ui`, `language`, `richtext`, `markdown`, `worker-db`, `utils`, `service-worker`.
- 1.3 — Cada package com `deno.jsonc` próprio (`name`, `exports`, `version`).
- 1.4 — Configurar `@std/testing/bdd` + `@std/assert` como padrão de testes.
- 1.5 — ADRs 001–008 já existentes + novos ADRs das decisões recentes (RichText mantido, Markdown futuro, worker-db centralizado, BatchProcessor adiado).
- 1.6 — CI: `deno test`, `deno lint`, `deno fmt --check`.

**Nota de arquitetura (ADR 030):** A arquitetura está planejada para ser simplificada: o desenvolvimento deve ocorrer **inteiramente em `packages/core`**, mantendo apenas `packages/server`, `packages/ui` e `packages/service-worker` como pacotes de suporte para testes. Os pacotes `packages/utils` e `vendor-packages/worker-db (ver ADR 030)` serão substituídos pelas bibliotecas JSR `jsr:@vanaware/buildit` e `jsr:@vanaware/workerdb`. Enquanto isso, manter os pacotes atuais sem remover nada — a substituição será feita manualmente pelo usuário.

**Critério de aceite:** `deno task test && deno task lint && deno task fmt` sem erros.

---

### FASE 2 — Tempo e Geometria

**Objetivo:** Base temporal do motor. Tudo depende disso.

**Referências TJ:**
- `lib/taskjuggler/TjTime.rb` ← **fonte primária**
- `lib/taskjuggler/Interval.rb`
- `lib/taskjuggler/IntervalList.rb`
- `lib/taskjuggler/WorkingHours.rb`
- `lib/taskjuggler/RealFormat.rb`
- `docs/tj3-engine/01-blueprint-parser.md` (seção TjTime)
- `docs/tj3-engine/02-bluprint-engine1.md` (seção TjTime)

**Subfases:**
- 2.1 — `TjTime`: representação em **segundos desde epoch**, parsing `YYYY-MM-DD[-HH:MM[:SS][-TZ]]`, `align(clock)`, `utc()`, `secondsOfDay(tz)`, `+`/`-`/`<`/`<=`/`>`/`>=`/`==`/`<=>`, `upto(end, step)`.
- 2.2 — `TjTime` normalizações: `beginOfHour`, `midnight`, `beginOfWeek(startMonday)`, `beginOfMonth`, `beginOfQuarter`, `beginOfYear`.
- 2.3 — `TjTime` avanços: `hoursLater`, `sameTimeNextHour`, `sameTimeNextDay`, `sameTimeNextWeek`, `sameTimeNextMonth`, `sameTimeNextQuarter`, `sameTimeNextYear`, `nextDayOfWeek(dow)`.
- 2.4 — `TjTime` diferenças: `hoursTo`, `daysTo`, `weeksTo`, `monthsTo`, `quartersTo`, `yearsTo` (contagem por `sameTimeNext*`).
- 2.5 — `TjTime` timezone: `checkTimeZone`, `setTimeZone`, `timeZone`, `localtime`, `gmtime`. Usar `Intl.DateTimeFormat` + `Temporal` (proposta) ou lib auxiliar.
- 2.6 — `Interval<S, E>` genérico: `contains?`, `overlaps?`, `intersection`, `combine`, `<=>`.
- 2.7 — `TimeInterval` (construtor polimórfico: 1 TjTime, 2 TjTime, 1 TimeInterval; `duration`).
- 2.8 — `ScoreboardInterval` (conversão datas ↔ índices, `startDate`, `endDate`).
- 2.9 — `IntervalList`: `&` (interseção O(n+m)), `<<` (merge automático), `append` (alias).
- 2.10 — `WorkingHours`: `days` (7 × `[from, to][]`), `setWorkingHours`, `timezone=`, `onShift?(arg)`, `timeOff?(interval)`, `weeklyWorkingHours`, `deep_clone`, `==`. Scoreboard interno com `Scoreboard`.
- 2.11 — `RealFormat`: `format(number)`, `to_s`, parâmetros `[signPrefix, signSuffix, thousandsSep, fractionSep, fractionDigits]`.

**Testes obrigatórios:** parsing de datas ISO, timezones `America/Sao_Paulo`, interseção de `IntervalList`, `onShift?` em feriados.

---

### FASE 3 — Modelo de Atributos

**Objetivo:** Sistema de tipos de atributos com herança e scenario-specific.

**Referências TJ:**
- `lib/taskjuggler/AttributeBase.rb`
- `lib/taskjuggler/AttributeDefinition.rb`
- `lib/taskjuggler/Attributes.rb` (~30 subclasses)
- `lib/taskjuggler/deep_copy.rb`
- `docs/tj3-engine/06-blueprint-engine5.md` (seção Attributes)

**Subfases:**
- 3.1 — `AttributeBase` com `mode` (0=provided, 1=inherited, 2=computed), `reset`, `inherit`, `set`, `get`, `value`, `nil?`, `isList?`, `to_s`, `to_num`, `to_sort`, `to_rti`, `to_tjp`, `quotedString`.
- 3.2 — `ListAttributeBase`.
- 3.3 — `AttributeOverwrite` exception.
- 3.4 — `AttributeDefinition` (imutável, `freeze`, campos `id`, `name`, `objClass`, `inheritedFromParent`, `inheritedFromProject`, `scenarioSpecific`, `default`, `userDefined`).
- 3.5 — Atributos simples: `StringAttribute`, `IntegerAttribute`, `FloatAttribute`, `BooleanAttribute`, `DateAttribute`, `DurationAttribute`, `RichTextAttribute`, `ReferenceAttribute`, `SymbolAttribute`, `PropertyAttribute`, `AccountAttribute`, `RealFormatAttribute`, `LimitsAttribute`, `ShiftAssignmentsAttribute`, `WorkingHoursAttribute`, `LogicalExpressionAttribute`.
- 3.6 — Atributos lista: `FlagListAttribute`, `ResourceListAttribute`, `TaskListAttribute`, `AllocationAttribute`, `BookingListAttribute`, `ChargeListAttribute`, `ChargeSetListAttribute`, `DependencyListAttribute`, `TaskDepListAttribute`, `LogicalExpressionListAttribute`, `LeaveListAttribute`, `LeaveAllowanceListAttribute`, `ColumnListAttribute`, `FormatListAttribute`, `ScenarioListAttribute`, `NodeListAttribute`, `SortListAttribute`, `JournalSortListAttribute`, `DefinitionListAttribute`, `TimeIntervalListAttribute`, `SymbolListAttribute`, `AccountCreditListAttribute`.
- 3.7 — Cada subclasse com `tjpId` estático.
- 3.8 — `deepClone` em TS (`structuredClone` + custom para referências a propriedades).

**Testes:** cada atributo com valor válido + inválido; herança (parent → child); `scenarioSpecific` propagação.

---

### FASE 4 — Árvore de Propriedades

**Objetivo:** `PropertyTreeNode`, `PropertySet`, `ScenarioData`, `Scenario`, `PTNProxy`.

**Referências TJ:**
- `lib/taskjuggler/PropertyTreeNode.rb` ← **central**
- `lib/taskjuggler/PropertySet.rb`
- `lib/taskjuggler/ScenarioData.rb`
- `lib/taskjuggler/Scenario.rb`
- `lib/taskjuggler/PTNProxy.rb`
- `docs/tj3-engine/02-bluprint-engine1.md` (seções 3 e 4)

**Subfases:**
- 4.1 — `PropertyTreeNode`: construtor com `propertySet`, `id`, `name`, `parent`; árvore `children`/`adoptees`/`stepParents`; `fullId`, `logicalId`, `level`, `getBSIndicies`, `getIndicies`, `addChild`, `isChildOf?`, `leaf?`, `container?`, `ancestors`, `root`, `kids`, `parents`, `all`, `allLeaves`.
- 4.2 — `PropertyTreeNode` atributos: `@attributes` (lazy via Proxy), `@scenarioAttributes` (array por cenário), `get`, `getAttribute`, `force`, `set`, `[]=`, `[]`, `provided`, `inherited`, `modified`, `attributeDefinition`, `checkFailsAndWarnings`.
- 4.3 — `PropertyTreeNode` herança: `inheritAttributes` (parent + project), `backupAttributes`, `restoreAttributes`.
- 4.4 — `PropertyTreeNode` adoção: `adopt(property)`, `getAdopted(property)`, validações (self, duplicate leaf).
- 4.5 — Delegação para `ScenarioData` via `Proxy` (em vez de `method_missing`) — **decisão de design TS**.
- 4.6 — `PropertySet`: `flatNamespace`, `addAttributeType`, `eachAttributeDefinition`, `knownAttribute?`, `hasQuery?`, `scenarioSpecific?`, `inheritedFromProject?`, `inheritedFromParent?`, `listAttribute?`, `defaultValue`, `attributeName`, `attributeType`, `addProperty`, `removeProperty`, `clearProperties`, `[]`, `index`, `levelSeqNo`, `maxDepth`, `items`, `empty?`, `topLevelItems`, `each`, `to_ary`.
- 4.7 — `ScenarioData`: `property`, `project`, `scenarioIdx`, `attributes`, `a(attributeName)`, `error`, `warning`, `info`, `deep_clone`.
- 4.8 — `Scenario`: `all()`, `allLeaves(includeSelf)`, `initialize`.
- 4.9 — `PTNProxy`: `ptn`, `parent`, `logicalId`, `set`, `get`, `[]`, `level`, `isChildOf?`, `getIndicies`, `method_missing`, `is_a?`.

**Testes:** herança 3 níveis; cenário derivado herda bookings; `adopt` duplicado rejeitado; `BSI` correto.

---

### FASE 5 — Entidades Concretas

**Objetivo:** `Task`, `Resource`, `Account`, `Shift`, `Report` (esqueleto).

**Referências TJ:**
- `lib/taskjuggler/Task.rb`
- `lib/taskjuggler/Resource.rb`
- `lib/taskjuggler/Account.rb`
- `lib/taskjuggler/Shift.rb`
- `lib/taskjuggler/Report.rb`
- `lib/taskjuggler/Project.rb` (seção de definição dos atributos por PropertySet) ← **CRÍTICO**

**Subfases:**
- 5.1 — `Task` + `TaskScenario` (esqueleto): `@data[]`, `method_missing` → `TaskScenario`.
- 5.2 — `Resource` + `ResourceScenario`.
- 5.3 — `Account` + `AccountScenario`.
- 5.4 — `Shift` + `ShiftScenario`.
- 5.5 — `Report` + `ReportScenario` (dummy para flags).
- 5.6 — **Definição dos AttributeDefinitions por PropertySet** (copiar do `Project.rb`): `scenarios`, `shifts`, `accounts`, `resources`, `tasks`, `reports`.

**Testes:** cada entidade instanciável; cada `addAttributeType` registrado corretamente.

---

### FASE 6 — Scoreboard e Estruturas Base

**Objetivo:** Scoreboard bit-encoded + limites + shifts.

**Referências TJ:**
- `lib/taskjuggler/Scoreboard.rb` ← **central**
- `lib/taskjuggler/Limits.rb`
- `lib/taskjuggler/ShiftAssignments.rb`
- `lib/taskjuggler/ShiftScenario.rb`
- `docs/tj3-engine/02-bluprint-engine1.md` (seção Scoreboard)
- `docs/tj3-engine/05-blueprint-engine4.md` (seções Limits e ShiftAssignments)

**Subfases:**
- 6.1 — `Scoreboard`: `Int32Array`, `idxToDate`, `dateToIdx`, `each`, `each_index`, `collect!`, `[]`, `[]=`, `get`, `set`, `collectIntervals(iv, minDuration)`.
- 6.2 — Codificação de bits: `nil` (livre), `Task` (alocado), `Integer` (leave bits 2–5, work-time bit 1, override bit 8).
- 6.3 — `Limits` + `Limit`: `setLimit` (dailymax/min, weeklymax/min, monthlymax/min, maximum/minimum), `inc`, `dec`, `ok?`, `reset`, `idxToSbIdx`.
- 6.4 — `ShiftAssignments` + `ShiftAssignment`: `addAssignment` (não-sobreposição), `getSbSlot`, `assigned?`, `onShift?`, `timeOff?`, `onLeave?`, `collectTimeOffIntervals`, `hashKey`, compartilhamento de scoreboards via `@@scoreboards`.

**Testes:** bits do scoreboard; interseção de leaves; compartilhamento de scoreboard idêntico.

---

### FASE 7 — Scheduler Core

**Objetivo:** O coração. Loop slot-a-slot.

**Referências TJ:**
- `lib/taskjuggler/TaskScenario.rb` ← **central**
- `lib/taskjuggler/ResourceScenario.rb` ← **central**
- `lib/taskjuggler/Allocation.rb`
- `lib/taskjuggler/Booking.rb`
- `lib/taskjuggler/TaskDependency.rb`
- `docs/tj3-engine/03-bluprint-engine2.md` (seção 3 — TaskScenario)
- `docs/tj3-engine/05-blueprint-engine4.md` (seções Allocation, Booking, TaskDependency)

**Subfases:**
- 7.1 — `TaskDependency`: `taskId`, `task`, `onEnd`, `gapDuration`, `gapLength`, `resolve(project)`, `==`.
- 7.2 — `Allocation`: `candidates`, `selectionMode` (0–4), `persistent`, `mandatory`, `atomic`, `lockedResource`, `shifts`, `candidates(scenarioIdx)`, `onShift?(sbIdx)`.
- 7.3 — `Booking`: `resource`, `task`, `intervals`, `overtime` (0/1/2), `sloppy` (0/1/2), `sourceFileInfo`, `to_s`, `to_tjp`.
- 7.4 — `TaskScenario.prepareScheduling`: reset de `@property['startpreds'|'startsuccs'|'endpreds'|'endsuccs']`, `@isRunAway`, `@currentSlotIdx`, `@doneDuration`/`@doneLength`/`@doneEffort`, `@durationType` (`effortTask`|`lengthTask`|`durationTask`|`startEndTask`), `markAsMilestone`, coleta de `@allLimits`, `@mandatories`, `bookBookings`.
- 7.5 — `TaskScenario.Xref`: resolve `depends`/`precedes`, popula 4 listas, `checkDependency`.
- 7.6 — `TaskScenario.propagateInitialValues`, `preScheduleCheck` (validações: overspecified, underspecified, container_duration, milestone_duration, task_overspecified, task_underspecified).
- 7.7 — `TaskScenario.checkForLoops` (DFS com `@deadEndFlags`).
- 7.8 — `TaskScenario.calcCriticalness`, `calcPathCriticalness`, `calcPathCriticalnessEndSuccs`.
- 7.9 — `TaskScenario.schedule()`: loop principal, `scheduleSlot()` (dispatch por `@durationType`), `bookResources()`, `bookResource()`, `propagateDate()`, `scheduleContainer()`, `earliestStart()`, `latestEnd()`, `readyForScheduling?`, `markAsScheduled`, `markAsRunaway`, `bookBookings`, `rollbackBookings`.
- 7.10 — `ResourceScenario.prepareScheduling`, `calcCriticalness`, `setDirectReports`, `setReports`, `finishScheduling`.
- 7.11 — `ResourceScenario.available?`, `booked?`, `bookedTask`, `book(sbIdx, task, force)`, `bookBooking(sbIdx, booking)`, `bookedEffort`.
- 7.12 — `ResourceScenario.initScoreboard` (working hours, leaves globais, leaves do resource, shifts com `replace`).
- 7.13 — `ResourceScenario.getAllocatedSlots`, `getFreeSlots`, `getWorkSlots`, `getLeaveSlots`, `getTimeOffSlots`, `getEffectiveWork`, `getEffectiveFreeWork`, `getEffectiveFreeTime`, `treeSum`, `fitIndicies`, `collectTimeOffIntervals`, `collectLeaveIntervals`.

**Testes:** projeto de 3 tarefas em cadeia com ASAP; ALAP com `end` fixo; recurso compartilhado; milestone automático; runaway detection; loop detection.

---

### FASE 8 — Sistema Financeiro

**Objetivo:** Custos, receitas, balanço. **Alta prioridade.**

**Referências TJ:**
- `lib/taskjuggler/Charge.rb`
- `lib/taskjuggler/ChargeSet.rb`
- `lib/taskjuggler/AccountCredit.rb`
- `lib/taskjuggler/AccountScenario.rb`
- `docs/tj3-engine/10-blueprint-finance.md` ← **blueprint completo**

**Subfases:**
- 8.1 — `Charge`: `amount`, `mode` (`onStart`|`onEnd`|`perDiem`), `task`, `scenarioIdx`, `turnover(period)`.
- 8.2 — `ChargeSet`: `set`, `master`, `addAccount`, `complete`, `share`, `each`, `to_s`. Validação de 100%.
- 8.3 — `AccountCredit`: `date`, `description`, `amount`.
- 8.4 — `AccountScenario.query_balance`, `query_turnover`, `turnover(startIdx, endIdx)` (privado, recursivo: credits + filhos + aggregate tasks/resources + meta-account balance).
- 8.5 — `TaskScenario.turnover(startIdx, endIdx, account, resource, includeKids)` — combina `resourceCost` + `otherCost` × `chargeset shares`.
- 8.6 — `ResourceScenario.turnover`, `cost`, `query_cost`, `query_revenue`, `query_rate`.
- 8.7 — `TaskScenario.query_cost`, `query_revenue`.
- 8.8 — `AccountListRE` (na Fase 14, mas o `balance` depende daqui).

**Testes:** chargeset 70/30; charge perDiem 10 dias; balance revenue−cost; créditos manuais.

---

### FASE 8.1 — Nova funcionalidade de custos

**Objetivo:** Implementar Material, Charge estendido, Booking estendido e Tracking Scenario (redefinido) sem perder a essência e os modos de cálculo do TaskJuggler.

**Referências TJ:**
- `lib/taskjuggler/Charge.rb` (blueprint para charge)
- `docs/tj3-engine/10-blueprint-finance.md` (blueprint completo)

**Subfases:**
- 8.1.1 — Material (entidade): `id`, `unit`, `unitPrice`, `chargeset`, `totalQuantity`.
- 8.1.2 — Material allocation: `onstart`, `onend`, `perhour`, `perday`, `perweek`, `distributed`, `distribution { ... }`.
- 8.1.3 — Charge estendido: mesmos modificadores que material.
- 8.1.4 — Booking estendido: tipos `effort`, `charge`, `material` com valor e data/intervalo.
- 8.1.5 — Tracking Scenario (redefinido): papéis `plan`, `real`, `optimistic` para designar realidade oficial.
- 8.1.6 — Integração com Core: processar alocações de material, charge estendido, booking estendido, respeitar tracking scenario.
- 8.1.7 — Testes de aceitação: cada nova entidade com testes unitários e integração.
- 8.1.8 — Documentação: atualizar plano e exemplos.
- 8.1.9 — Re-exportação: exportar entidades em `packages/core/mod.ts`.
- 8.1.10 — Verificação final: `deno task check-all`, `deno task test`, sem stubs `NotYetImplementedError`.

**Testes:** 163 testes core, 37 tarefas atômicas, 11 testes unitários por nova entidade.

### Fase 8.2 — Modelo Contábil Estendido

Reescreve o motor de agregação contábil do SyntaxMesh. Contas deixam de ser
exclusivas (`aggregate` vira filtro opcional); subtotais por tipo são mantidos em
buckets; todo lançamento vira `CostEvent` auditável; múltiplos chargesets por
task/recurso/material são permitidos (um por top-level); motor de precedência
explícito com modos `force` e `fallback`; bookings passam a ser scenario-aware.

Duração estimada: 5–8 dias.
Documento: `docs/syntaxmesh/fases/fase-8.2-modelo-contabil-estendido.md`.
Tarefas: `docs/syntaxmesh/fases/fase-8.2-tarefas.md`.

- **Plano:** [fase-8.2-modelo-contabil-estendido.md](./fase-8.2-modelo-contabil-estendido.md)
- **Tarefas:** [fase-8.2-tarefas.md](./fase-8.2-tarefas.md)
- **ADR:** [031 — Modelo Contábil Estendido](../decisoes/020-modelo-contabil-estendido.md)
- **Duração:** 5–8 dias
- **Depende de:** Fases 2–8, 8.1
- **Bloqueia:** Fases 9, 14, 21

---

### FASE 9 — Orquestrador e Cache

**Objetivo:** `Project`, `TaskJuggler`, `DataCache`, `PropertyList`, `MessageHandler`, `Log`.

**Referências TJ:**
- `lib/taskjuggler/Project.rb` ← **central**
- `lib/taskjuggler/TaskJuggler.rb`
- `lib/taskjuggler/DataCache.rb`
- `lib/taskjuggler/PropertyList.rb`
- `lib/taskjuggler/MessageHandler.rb`
- `lib/taskjuggler/Log.rb`
- `lib/taskjuggler/TjException.rb`
- `lib/taskjuggler/Tj3Config.rb`, `AppConfig.rb`, `version.rb`
- `docs/tj3-engine/10-blueprint-finance.md` (seção DataCache)
- `docs/tj3-engine/11-blueprint-apoio.md`

**Subfases:**
- 9.1 — `DataCache` (singleton, `entries` Map, `highWaterMark`, `lowWaterMark`, `stores`, `hits`, `misses`, `collisions`, `cached(...args, block)`, `flush`, `resize`, `to_s`). **Crítico para performance.**
- 9.2 — `PropertyList`: `items`, `propertySet`, `query`, `sortingLevels`, `sortingCriteria`, `sortingUp`, `scenarioIdx`, `setSorting`, `resetSorting`, `append`, `treeMode?`, `sort!` (2 passes para tree mode), `itemIndex`, `index`, `includeAdopted`, `checkForDuplicates`, `include?`, `[]`, `to_ary`.
- 9.3 — `MessageHandler` (singleton): `messages`, `errors`, `outputLevel`, `logLevel`, `logFile`, `hideScenario`, `abortOnWarning`, `baselineSFI`, `trapSetup`, `fatal`, `error`, `critical`, `warning`, `info`, `debug`, `clear`, `to_s`.
- 9.4 — `Log`: `level`, `stack`, `segments`, `silent`, `progress`, `progressMeter`, `enter`, `exit`, `msg`, `status`, `startProgressMeter`, `stopProgressMeter`, `activity`, `progress`.
- 9.5 — `TjException`, `TjRuntimeError`, `AttributeOverwrite`.
- 9.6 — `Project`: `@attributes` (Map com todos os atributos de projeto), `[]`, `[]=`, `scenarioCount`, `dailyWorkingHours`, `weeklyWorkingDays`, `monthlyWorkingDays`, `yearlyWorkingDays`, `slotsToDays`, `scenario(arg)`, `scenarioIdx(sc)`, `shift`, `account`, `task`, `resource`, `report`, `reportByName`, `schedule`, `enableTraceReports`, `checkReports`, `generateReports`, `generateReport`, `listReports`, `checkTimeSheets`, `add*`/`removeAccount`, `isWorkingTime`, `hasWorkingTime`, `convertToDailyLoad`, `scoreboardSize`, `idxToDate`, `dateToIdx`, `collectTimeOffIntervals`, `workingDays`, `getWorkSlots`, `anyResourceAvailable?`, `maxScheduleGranularity` (estático), `attributeName`, `journal`, `to_s`, `deep_clone`.
- 9.7 — `Project.prepareScenario`, `finishScenario`, `scheduleScenario`, `initScoreboards`, `computeResourceAvailabilities`, `matchingReports`.
- 9.8 — `TaskJuggler` top-level: `parse`, `schedule`, `generateReports`, `generateReport`, `listReports`, `freeze`, `checkTimeSheet`, `checkStatusSheet`, `projectId`, `projectName`, `errors`, `initialize` (UTC forçado).
- 9.9 — `AppConfig`, `Tj3Config`, `version`.

**Testes:** cache hit/miss; PropertyList tree sort; `Project.schedule` com 3 cenários; mensagens com `baselineSFI`.

---

### FASE 10 — Parser e Linguagem

**Objetivo:** Lexer, parser FSM, gramática TJP, i18n.

**Referências TJ:**
- `lib/taskjuggler/TextParser.rb` + `TextParser/*` (Pattern, Rule, State, MacroTable, StackElement, TokenDoc, SourceFileInfo)
- `lib/taskjuggler/ProjectFileScanner.rb`
- `lib/taskjuggler/ProjectFileParser.rb`
- `lib/taskjuggler/TjpSyntaxRules.rb` (~300 `rule_*`) ← **gigante**
- `docs/tj3-engine/01-blueprint-parser.md`

**Subfases:**
- 10.1 — `SourceFileInfo` (`fileName`, `lineNo`, `columnNo`, `to_s`).
- 10.2 — `TokenDoc` (`name`, `text`, `typeSpec`, `pattern`).
- 10.3 — `Macro` + `MacroTable` (`add`, `clear`, `include?`, `resolve`).
- 10.4 — `StackElement` (`val`, `sourceFileInfo`, `function`, `state`, `insert`, `store`, `each`, `length`).
- 10.5 — `StateTransition` + `State` (`rule`, `pattern`, `index`, `transitions`, `noReduce`, `addTransitions`, `addTransition`, `transition(token)`, `expectedTokens`, `to_s`).
- 10.6 — `Pattern` (`keyword`, `doc`, `supportLevel`, `seeAlso`, `exampleFile`, `exampleTag`, `tokens`, `function`, `generateStates`, `addTransitionsToState`, `setDoc`, `setArg`, `setLastSyntaxToken`, `setSupportLevel`, `setSeeAlso`, `setExample`, `[]`, `each`, `optional?`, `terminalSymbol?`, `terminalTokens`, `to_syntax`, `to_s`).
- 10.7 — `Rule` (`name`, `patterns`, `optional`, `repeatable`, `keyword`, `doc`, `addPattern`, `include?`, `setOptional`, `optional?`, `generateStates`, `addTransitionsToState`, `setRepeatable`, `setDoc`, `setArg`, `setLastSyntaxToken`, `setSupportLevel`, `setSeeAlso`, `setExample`, `pattern`, `to_syntax`, `dump`).
- 10.8 — `TextParser` FSM: `rules`, `variables`, `blockedVariables`, `cr`, `states`, `stack`, `initRules`, `newRule`, `pattern`, `optional`, `repeatable`, `updateParserTables`, `parse(ruleName)`, `sourceFileInfo`, `error`, `warning`, `parseFSM`, `finishPattern`, `saveFsmStack`, `restoreFsmStack`, `getNextToken`.
- 10.9 — `Scanner` genérico: `StreamHandle`, `FileStreamHandle`, `BufferStreamHandle`, `mode=`, `open`, `close`, `include`, `sourceFileInfo`, `fileName`, `lineNo`, `nextToken`, `returnToken`, `addMacro`, `macroDefined?`, `expandMacro`, `scanToken`, `message`.
- 10.10 — `ProjectFileScanner`: token patterns (`INTEGER`, `FLOAT`, `DATE`, `TIME`, `STRING`, `ID`, `ID_WITH_COLON`, `ABSOLUTE_ID`, `MACRO`, `LITERAL`), modos (`:tjp`, `:dqString`, `:sqString`, `:szrString`, `:cppComment`, `:macroCall`, `:macroDef`), `to_i`, `to_f`, `to_date`, `to_time`, `startStringDQ/SQ/SZR`, `startMacroCall`, `endMacroCall`, `environmentVariable`, `startMacroDef`, `endMacroDef`.
- 10.11 — `ProjectFileParser`: `@scanner`, `@variables`, `@project`, `@property`, `@scenarioIdx`, `@idStack`, `@fileStack`, `@taskprefix`, `@resourceprefix`, `@accountprefix`, `@reportprefix`, `@allocate`, `@booking`, `@journalEntry`, `@navigator`, `@limits`, `@limitInterval`, `@limitResources`, `@shiftAssignments`, `@column`, `@timeSheet`, `@timeSheetRecord`, `@sheetAuthor`, `@sheetStart`, `@sheetEnd`, `@reportCounter`, `@projectId`, `@sortProperty`, `@ruleToExtend`, `@ruleToExtendWithScenario`, `@propertySet`, `open`, `close`, `nextToken`, `returnToken`, `setGlobalMacros`, `parseReportAttributes`, `weekDay`, `checkContainer`, `checkInterval`, `checkBooking`, `extendPropertySetDefinition`, `newRichText`, `newReport`, `setLimit`, `setDurationAttribute`, `allOrNothingListRule`, `listRule`, `commaListRule`, `optionsRule`, `singlePattern`, `doc`, `descr`, `arg`, `lastSyntaxToken`, `level`, `also`, `example`, `columnTitle`, `initFileStack`, `pushFileStack`, `popFileStack`, `appendScListAttribute`.
- 10.12 — `TjpSyntaxRules`: **~300 regras** divididas em blocos (rules 1–50, 51–100, ...). Cada `rule_*` com `pattern`, `doc`, `arg`, `example`, `also`, `level`.
- 10.13 — **`@syntaxmesh/language`**: `LanguageDefinition` (`id`, `name`, `keywords`, `units`), `LanguageRegistry` (`get`, `register`, `all`), `canonical.ts` (tipo `CanonicalKeyword`), `en.ts`, `pt-BR.ts`, `es.ts`.
- 10.14 — Diretiva `language "pt-BR"` no `.tjp` (tratada pelo Scanner antes de qualquer keyword). ⚠️ **Caminho pt/es experimental** (decisão 2026-11-07): vocabulário e cobertura sujeitos a mudanças; a **recomendação atual** é escrever projetos em **inglês** — `en` é a única via estável auditada pela regra zero (ADR 011) e usada nos goldens F21 como via recomendada ao usuário. Ver `04-linguagem-multilingue.md`.
- 10.15 — Resolvedor de sinônimos: keyword → canônica, com erro se ambíguo.

**Testes:** lexing de cada tipo; parsing de `project`, `task`, `resource`, `account`, `shift`, `scenario`, `report`; i18n (AST igual em en/pt-BR/es); macros `${N}`; includes.

**Complemento (extensões pós-Fase 10):** `fase-10-complemento1.md` (#1–#5), `fase-10-complemento2.md` (#6/#6a) e `fase-10-complemento3.md` (tipo `markdown` em `extend`, ADR 039 — PLANEJADA 2026-11-06) — tarefas em `fase-10-complemento-tarefas.md` (Blocos C0–C4 + adendo C5, tocam Fases 5/7/8.1/10) e adendos nos `-tarefas.md` das Fases 13/14/16/18/19/20/21. O parser **não** cobria `material` (Fase 8.1 definiu só o modelo) nem `timebasis`/`picture`/`format`/`breakdownreport`/`rdoreport`.

---

### FASE 11 — Expressões Lógicas e Queries

**Objetivo:** Motor de expressões lógicas e ponte para reports.

**Referências TJ:**
- `lib/taskjuggler/LogicalExpression.rb`
- `lib/taskjuggler/LogicalOperation.rb`
- `lib/taskjuggler/LogicalFunction.rb`
- `lib/taskjuggler/Query.rb`
- `lib/taskjuggler/SimpleQueryExpander.rb`
- `docs/tj3-engine/03-bluprint-engine2.md` (seção 5)
- `docs/tj3-engine/14-blueprint-others.md` (seção Query)

**Subfases:**
- 11.1 — `LogicalOperation`: `operand1`, `operand2`, `operator`, `eval(expr)`, `to_s(query)`, `evalBinaryOperation`, `coerceBoolean`, `coerceNumber`, `coerceString`, `coerceTime`.
- 11.2 — `LogicalAttribute` (`attribute`, `scenario`, `eval`), `LogicalFlag` (`opnd`, `eval`, `to_s`).
- 11.3 — `LogicalFunction`: 14 funções (`hasalert`, `isactive`, `ischildof`, `isdependencyof`, `isdutyof`, `isfeatureof`, `isleaf`, `ismilestone`, `isongoing`, `isresource`, `isresponsibilityof`, `istask`, `isvalid`, `treelevel`), sufixo `_` inverte property/scopeProperty.
- 11.4 — `LogicalExpression`: `operation`, `query`, `sourceFileInfo`, `eval(query)`, `to_s(query)`, `error(text)`.
- 11.5 — `Query`: `project`, `propertyType`, `propertyId`, `property`, `scopePropertyType`, `scopePropertyId`, `scopeProperty`, `attributeId`, `scenario`, `scenarioIdx`, `start`, `end`, `startIdx`, `endIdx`, `loadUnit`, `numberFormat`, `currencyFormat`, `timeFormat`, `listItem`, `listType`, `hideJournalEntry`, `journalMode`, `journalAttributes`, `sortJournalEntries`, `costAccount`, `revenueAccount`, `selfContained`, `customData`, `setCustomData`, `process`, `assignList`, `to_s`, `to_num`, `to_sort`, `to_rti`, `result`, `scaleDuration`, `scaleLoad`, `scaleValue`, `resolvePropertyId`, `reset`.
- 11.6 — `SimpleQueryExpander`: `inputStr`, `query`, `sourceFileInfo`, `expand()` (`<-scenario->`, `<-name->`).

**Testes:** `a | b & c` = `(a | b) & c`; `isvalid` com DateAttribute; `hidetask` com múltiplos operadores; Query.scaleDuration.

---

### FASE 12 — RichText (compatibilidade TJP)

**Objetivo:** Manter Markup MediaWiki para compatibilidade total com `.tjp`.

**Referências TJ:**
- `lib/taskjuggler/RichText.rb`
- `lib/taskjuggler/RichText/*` (Document, Element, Parser, Scanner, Snip, SyntaxRules, TOCEntry, TableOfContents, FunctionHandler, FunctionExample, RTFHandlers, RTFNavigator, RTFQuery, RTFReport, RTFReportLink, RTFWithQuerySupport)

**Subfases:**
- 12.1 — `RichText` (constructor, `generateIntermediateFormat(sectionCounter, tokenSet)`, `functionHandler(name, block)`).
- 12.2 — `RichTextScanner`: modos (`:bop`, `:bol`, `:inline`, `:nowiki`, `:html`, `:ref`, `:href`, `:func`), tokens (`LINEBREAK`, `SPACE`, `WORD`, `BOLD`, `ITALIC`, `CODE`, `BOLDITALIC`, `PRE`, `HREF`, `HREFEND`, `REF`, `REFEND`, `HLINE`, `HTMLBLOB`, `FCOLSTART`, `FCOLEND`, `QUERY`, `INLINEFUNCSTART`, `INLINEFUNCEND`, `BLOCKFUNCSTART`, `BLOCKFUNCEND`, `ID`, `STRING`, `TITLE1-4`, `TITLE1END-4END`, `BULLET1-4`, `NUMBER1-4`).
- 12.3 — `RichTextParser` + `RichTextSyntaxRules`.
- 12.4 — `RichTextElement`: `richText`, `category`, `children`, `data`, `appendSpace`, `cleanUp`, `empty?`, `tableOfContents`, `internalReferences`, `to_s`, `to_tagged`, `to_html`, `children_to_s`, `checkHandler`, `convertToID`, `sTitle`, `htmlTitle`, `htmlObject`, `textBlockFormat`, `textBlockIndent`.
- 12.5 — `RichTextIntermediate`: `richText`, `functionHandlers`, `blockMode`, `sectionNumbers`, `lineWidth`, `indent`, `titleIndent`, `parIndent`, `listIndent`, `preIndent`, `linkTarget`, `cssClass`, `tree`, `registerFunctionHandler`, `functionHandler`, `empty?`, `tableOfContents`, `internalReferences`, `to_s`, `to_html`, `to_tagged`, `setQuery`.
- 12.6 — `RichTextSnip`, `RichTextDocument`, `TOCEntry`, `TableOfContents`, `RichTextImage`.
- 12.7 — `RichTextFunctionHandler` (abstrata), `FunctionExample`, `RTFHandlers`, `RTFNavigator`, `RTFQuery`, `RTFReport`, `RTFReportLink`, `RTFWithQuerySupport`.

**Testes:** parsing de cada markup; `to_html` equivalente ao Ruby; `to_s` (plain text); functions handlers.

---

### FASE 13 — Markdown (novo, futuro)

**Objetivo:** Formato going-forward. Wrapper sobre `@deno/gfm` + extensões.

**Referências TJ:** nenhuma (novo).

**Subfases:**
- 13.1 — Wrapper `@deno/gfm` (`markdownToHtml`, `markdownToText`).
- 13.2 — Extensões: cor (`<fcol:red>`), HTML inline permitido, funções customizadas (`[[query:...]]`, `[[report:...]]`, `[[navigator:...]]`).
- 13.3 — Mini-queries `<-name->` inline.
- 13.4 — Renderizador `to_s` (plain text).
- 13.5 — Migração gradual: RichText → Markdown.

**Nota:** Fase futura. Não bloqueia nada.

---

### FASE 14 — Relatórios

**Objetivo:** Pipeline completo de relatórios.

**Referências TJ:**
- `lib/taskjuggler/reports/Report.rb` ← **central**
- `lib/taskjuggler/reports/ReportBase.rb`
- `lib/taskjuggler/reports/TableReport.rb` ← **central**
- `lib/taskjuggler/reports/ReportTable.rb`
- `lib/taskjuggler/reports/ReportTableColumn.rb`
- `lib/taskjuggler/reports/ReportTableLine.rb`
- `lib/taskjuggler/reports/ReportTableCell.rb`
- `lib/taskjuggler/reports/ReportTableLegend.rb`
- `lib/taskjuggler/reports/TableReportColumn.rb`
- `lib/taskjuggler/TableColumnDefinition.rb`
- `lib/taskjuggler/TableColumnSorter.rb`
- `lib/taskjuggler/reports/ColumnTable.rb`
- `lib/taskjuggler/reports/ReportContext.rb`
- `lib/taskjuggler/reports/Navigator.rb`
- `lib/taskjuggler/reports/TaskListRE.rb`
- `lib/taskjuggler/reports/ResourceListRE.rb`
- `lib/taskjuggler/reports/AccountListRE.rb`
- `lib/taskjuggler/reports/TextReport.rb`
- `lib/taskjuggler/reports/ExportRE.rb`
- `lib/taskjuggler/reports/TjpExportRE.rb`
- `lib/taskjuggler/reports/MspXmlRE.rb`
- `lib/taskjuggler/reports/ICalReport.rb`
- `lib/taskjuggler/reports/NikuReport.rb`
- `lib/taskjuggler/reports/TraceReport.rb`
- `lib/taskjuggler/reports/CSVFile.rb`
- `lib/taskjuggler/reports/ChartPlotter.rb`
- `docs/tj3-engine/07-blueprint-engine6.md`
- `docs/tj3-engine/08-blueprint-engine7.md`
- `docs/tj3-engine/09-blueprint-engine8.md`

**Subfases:**
- 14.1 — `Report` (PropertyTreeNode): `typeSpec`, `content`, `generate(requestedFormats)`, `generateIntermediateFormat`, `to_html`, `interactive?`, `generateHTML`, `generateCSV`, `generateTJP`, `generateMspXml`, `generateNiku`, `generateICal`, `generateCTags`, `copyAuxiliaryFiles`, `checkFileName`, `absoluteFileName`.
- 14.2 — `ReportBase`: `report`, `project`, `a(attribute)`, `generateIntermediateFormat`, `filterAccountList`, `filterTaskList`, `filterResourceList`, `generateHtmlTableFrame`, `generateHtmlTableRow`, `rt_to_html`, `standardFilterOps`.
- 14.3 — `TableColumnDefinition` + `CellSettingPattern` + `CellSettingPatternList`.
- 14.4 — `TableReport` (base): `legend`, `@@propertiesById`, `@@propertiesByType`, `initialize`, `generateIntermediateFormat`, `to_html`, `to_csv`, `defaultColumnTitle`, `indent`, `alignment`, `calculated?`, `scenarioSpecific?`, `adjustColumnPeriod`, `generateHeaderCell`, `generateAccountList`, `generateTaskList`, `generateResourceList`, `generateTableCell`, `genStandardCell`, `genCalculatedCell`, `genCalChartAccountCell`, `genCalChartTaskCell`, `genCalChartResourceCell`, `setStandardCellAttributes`, `setCustomCellAttributes`, `setScenarioSettings`, `newCell`, `setIndent`, `setAccountCellBgColor`, `checkCellText`, `tryCellMerging`, `genCalChartHeader`.
- 14.5 — `ReportTable` + `ReportTableColumn` + `ReportTableLine` + `ReportTableCell` + `PlaceHolderCell`.
- 14.6 — `ReportTableLegend`.
- 14.7 — `TableColumnSorter`, `ColumnTable`.
- 14.8 — `ReportContext`: `project`, `report`, `query`, `dynamicReportId`, `childReportCounter`, `tasks`, `resources`, `attributeBackup`.
- 14.9 — `Navigator`: `id`, `hideReport`, `generate`, `to_html`, `filterReports`, `normalizeURL`, `findReportURL`.
- 14.10 — `TaskListRE`, `ResourceListRE`, `AccountListRE`.
- 14.11 — `TextReport`.
- 14.12 — `ExportRE` + `TjpExportRE` + `MspXmlRE`.
- 14.13 — `ICalReport` + `ICalendar`.
- 14.14 — `NikuReport`.
- 14.15 — `TraceReport` + `ChartPlotter`.
- 14.16 — `CSVFile`.

**Testes:** cada tipo de report; `columns` customizadas; `hidetask`/`hideresource`; CSV; JSON; HTML.

---

### FASE 15 — Gantt

**Objetivo:** Gantt chart completo em HTML+CSS.

**Referências TJ:**
- `lib/taskjuggler/reports/GanttChart.rb`
- `lib/taskjuggler/reports/GanttHeader.rb`
- `lib/taskjuggler/reports/GanttHeaderScaleItem.rb`
- `lib/taskjuggler/reports/GanttLine.rb`
- `lib/taskjuggler/reports/GanttTaskBar.rb`
- `lib/taskjuggler/reports/GanttMilestone.rb`
- `lib/taskjuggler/reports/GanttContainer.rb`
- `lib/taskjuggler/reports/GanttLoadStack.rb`
- `lib/taskjuggler/reports/GanttRouter.rb`
- `lib/taskjuggler/reports/CollisionDetector.rb`
- `lib/taskjuggler/reports/HTMLGraphics.rb`
- `docs/tj3-engine/16-blueprint-gantt.md` ← **blueprint completo**

**Subfases** (numeração canônica = `fase-15-gantt.md` / `fase-15-gantt-tarefas.md`):
- 15.0 — ADR 028 (Gantt HTML+CSS; número já reservado na tabela de ADRs).
- 15.1 — `HTMLGraphics`: `lineToHTML`, `rectToHTML`, `jagToHTML`, `diamondToHTML`, `arrowHeadToHTML`.
- 15.2 — `CollisionDetector`: `addBlockedZone`, `collision?`, `to_html`, `clip`, `addSegment`, `overlaps?`, `mergeable?`, `merge`.
- 15.3 — `GanttRouter`: `routeLines`, `route`, `placeLine`, `addLineTo`, `justify`.
- 15.4 — `GanttTaskBar`; 15.5 — `GanttMilestone`; 15.6 — `GanttContainer`; 15.7 — `GanttLoadStack`.
- 15.8 — `GanttHeaderScaleItem`; 15.9 — `GanttHeader`: `gridLines`, `nowLineX`, `markdateLineX`, `cellStartDates`, `height`, `to_html`, `generate`, `genHeaderScale`.
- 15.10 — `GanttLine`: `chart`, `query`, `tooltip`, `category`, `y`, `height`, `lineIndex`, `timeOffZones`, `content`, `to_html`, `getTask`, `addBlockedZones`, `generate`, `generateTask`, `generateResource`, `generateTimeOffZones`, `addHtmlTooltip` + legenda (`addGanttItem`).
- 15.11 — `GanttChart` (`SpecialCell`): `start`, `end`, `now`, `weekStartsMonday`, `header`, `width`, `scale`, `scales`, `table`, `markdate`, `viewWidth`, `generateByScale`, `generateByWidth`, `to_html`, `to_csv`, `dateToX`, `addLine`, `addTask`, `hasScrollbar?`, `completeChart`, `generateDepLines`, `generateTaskDepLines`.
- 15.12 — Integração `TaskReport`/`ResourceReport`: substituir os 2 stubs `NotYetImplementedError("16")` do caso `chart` em `table-report.ts` (`generateHeaderCell`/`generateTableCell`).
- 15.13 — Golden tests Gantt (`gantt-mweNNN.rb` + `generate_golden.ts` + `gantt.golden.json`).
- 15.14 — Verificação final (`check-all`, `check:stubs`, exports via `gantt/mod.ts`, smoke).

**Testes:** Gantt com granularidade week; dependency arrows; milestones; container tasks; load stacks.

---

### FASE 16 — Apoio ✅ Concluída (2026-11-03)

**Objetivo:** Estruturas auxiliares.

**Status:** 🟢 Concluída — código em `packages/core/src/{model,utils,logic}/`
(desvio de caminho: não existe `src/journal/`), registro em
`fase-16-apoio-tarefas.md`. Escopo ajustado pela varredura xray (2026-11-03):
**16.10 `AlgorithmDiff` cancelada** (DEAD no upstream); **16.9/16.14/16.15
movidas para a Fase 22** (`TernarySearchTree` + `KateSyntax`/`VimSyntax` →
`doc-core`); a Fase 16 é **dona única de `Resource#query_dashboard`**.

**Referências TJ:**
- `lib/taskjuggler/Journal.rb`
- `lib/taskjuggler/AlertLevelDefinitions.rb`
- `lib/taskjuggler/LeaveList.rb`
- `lib/taskjuggler/TernarySearchTree.rb` (movida para a Fase 22)
- `lib/taskjuggler/AlgorithmDiff.rb` (cancelada — DEAD)
- `lib/taskjuggler/TextFormatter.rb`
- `lib/taskjuggler/FileList.rb`
- `lib/taskjuggler/URLParameter.rb`
- `lib/taskjuggler/StdIoWrapper.rb`
- `lib/taskjuggler/UTF8String.rb`
- `lib/taskjuggler/KateSyntax.rb` (movida para a Fase 22)
- `lib/taskjuggler/VimSyntax.rb` (movida para a Fase 22)

**Subfases** (numeração canônica = `fase-16-apoio-tarefas.md`):
- 16.0 — ADR 029 (Journal + AlertLevel).
- 16.1 — `AlertLevelDefinition` + `AlertLevelDefinitions`.
- 16.2 — `JournalEntryList`.
- 16.3 — `Journal` + `JournalEntry` (índices `indexBy*`, `to_rti` com 7 modos + 2 extensões de mensagens).
- 16.4/16.5 — `Leave` + `LeaveTypes` + `LeaveList` + `LeaveAllowance(List)` + `to_tjp` dos atributos.
- 16.6 — `TextFormatter` (herdada da Fase 12).
- 16.7 — `FileList` + `FileRecord`.
- 16.8 — `URLParameter` (`encode`/`decode` com `fflate`).
- 16.11 — `StdIoWrapper` (adaptado: `stdIoWrapper` + `Results<T>`).
- 16.12 — `UTF8String` (no-op; helpers nativos).
- 16.13 — `deepClone` (revisão para os tipos novos).
- 16.16 — `TaskScenario.query_*` de journal/alert (herdada).
- 16.17 — `Resource#query_dashboard` + 7 consultas de licença.
- 16.18 — `LogicalFlag` (ramo Journal) + `hasalert`.
- 16.19 — Golden tests (journal + leaves, oracle Ruby).
- 16.20 — Verificação final.

**Testes:** Journal.alertLevel com hierarquia; `currentEntriesR` com dependências;
`to_rti` nos 7 modos (golden 17 casos); leaves (`typeIdx`/`balance`, golden 19
casos); smoke `tests/integration/smoke_after_phase_16_test.ts`.

---

### FASE 17 — HTML/XML

**Objetivo:** Geradores de HTML/XML.

**Referências TJ:**
- `lib/taskjuggler/XMLDocument.rb`
- `lib/taskjuggler/XMLElement.rb`
- `lib/taskjuggler/HTMLDocument.rb`
- `lib/taskjuggler/HTMLElements.rb`
- `lib/taskjuggler/ICalendar.rb`

**Subfases:**
- 17.1 — `XMLElement`: `name`, `attributes`, `selfClosing`, `children`, `[]=`, `[]`, `to_s(indent)`, `escape`, `indentation`.
- 17.2 — `XMLText`, `XMLNamedText`, `XMLComment`, `XMLBlob`.
- 17.3 — `XMLDocument`: `elements`, `<<`, `to_s`, `write(filename)`.
- 17.4 — `HTMLDocument` (`initialize(docType)`, `generateHead`, `html`).
- 17.5 — `HTMLElements` (HTML, HEAD, BODY, TITLE, META, etc.).
- 17.6 — `ICalendar`: `Person`, `Component`, `Todo`, `Event`, `Journal`, `to_s`, `dateTime`, `foldLines`.

**Testes:** geração de HTML válido; round-trip XML; iCal com `foldLines`.

---

### FASE 18 — Time/Status Sheets

**Objetivo:** Time sheets e status sheets.

**Referências TJ:**
- `lib/taskjuggler/TimeSheets.rb`
- `lib/taskjuggler/TimeSheetSender.rb`
- `lib/taskjuggler/TimeSheetReceiver.rb`
- `lib/taskjuggler/TimeSheetSummary.rb`
- `lib/taskjuggler/StatusSheetSender.rb`
- `lib/taskjuggler/StatusSheetReceiver.rb`
- `lib/taskjuggler/SheetHandlerBase.rb`
- `lib/taskjuggler/SheetSender.rb`
- `lib/taskjuggler/SheetReceiver.rb`

**Subfases:**
- 18.1 — `TimeSheetRecord` + `TimeSheet` + `TimeSheets`.
- 18.2 — `SheetHandlerBase`, `SheetSender`, `SheetReceiver`.
- 18.3 — `TimeSheetSender`, `TimeSheetReceiver`, `TimeSheetSummary`.
- 18.4 — `StatusSheetSender`, `StatusSheetReceiver`.

**Nota:** Email via SMTP requer servidor; no browser, pode ser adaptado para download/upload.

---

### FASE 19 — Storage

**Objetivo:** Persistência local via `@vanaware/workerdb`.

**Referências TJ:** nenhuma (novo).

**Subfases:**
- 19.1 — Wrapper `worker-db-client` (`get`, `set`, `del`, `keys`).
- 19.2 — CRUD de projetos (IndexedDB via worker-db).
- 19.3 — OPFS via worker-db (arquivos `.tjp`, `.tji`, autosave).
- 19.4 — Import/export `.tjp`.
- 19.5 — Autosave + recovery.

**Regra:** **Nunca** usar `idb-keyval` direto. **Sempre** via `@vanaware/workerdb`.

---

### FASE 20 — PWA + UI

**Objetivo:** Service Worker, manifest, Preact + Signals + BeerCSS.

**Referências TJ:** `docs/BeerCSS/`.

**Subfases:**
- 20.1 — Service Worker + manifest + offline.
- 20.2 — Shell, project explorer, editor.
- 20.3 — Feedback do parser, Gantt visual, relatórios.
- 20.4 — Language selector, tema, responsividade.
- 20.5 — Web Worker para Core/Scheduler.

**Nota:** `BatchProcessor` descartado por enquanto. Se performance degradar, avaliar Web Worker pool.

---

### FASE 21 — Compatibilidade e Qualidade

**Objetivo:** Golden tests, corpus multilíngue, performance, release.
**Reescopo (2026-11-03):** executa em **3 ondas** — 1ª valida o motor
**usando a CLI da Fase 24 como runner** (após as Fases 24 e 25, antes da 22); 2ª adapta o
suite para a extensão VS Code (após a 22); 3ª adapta para a PWA + UI (após a
20) e fecha o release. Ver Ordem de execução no topo deste arquivo e §0 de
`fase-21-compatibilidade-qualidade.md`.

**Referências TJ:**
- `docs/Learning/mwe001–mwe009/` (9 MWEs)
- `docs/taskjuggler/test/TestSuite/`

**Subfases:**
- 21.1 — Corpus de `.tjp` (inglês) + traduções (pt-BR, es).
- 21.2 — Golden tests: rodar `deno task taskjuggler` (tj3 real) e `tj3-ts` no mesmo fixture, comparar saída normalizada.
- 21.3 — Conformidade multilíngue (AST igual).
- 21.4 — Performance (benchmark em projetos grandes).
- 21.5 — Segurança, regressão, cross-browser.
- 21.6 — Build de produção, release.

**Runner (era "Opcional"):** o runner `tj3-ts` das golden tests é a CLI
`syntaxmesh` da **Fase 24** — não será construído runner próprio na Fase 21.

**Matriz de cobertura das extensões #1–#6a × camadas (26.28.1, F21¹ — 2026-11-15):**

> Legenda: `OK` = coberto por testes/goldens na 1ª onda (motor); `—` = não
> aplicável à extensão; `F19`/`F20` = adiado para a **3ª onda** (storage e
> PWA+UI ainda não iniciados). A 1ª onda valida o **motor**; storage/app entram
> na 3ª onda (plano §0). Camadas entregues: modelo (F8.1/8.2 + C2), parser
> (F10-C, Blocos C0–C4), journal (F16, ADR 029), markdown (F13/14-C), reports
> (F14-C, C0–C18).

| Extensão | modelo | parser | journal | sheets | markdown | reports | storage | app |
|---|---|---|---|---|---|---|---|---|
| #1 journalentry em material | OK | OK | OK | — | — | OK | F19 | F20 |
| #2 note em resource/material | OK | OK | OK | — | — | OK | F19 | F20 |
| #3 journal/note/supplement em account | OK | OK | OK | — | — | OK | F19 | F20 |
| #4 breakdownreport | OK | OK | — | — | — | OK | F19 | F20 |
| #5 RDO (picture/format/rdoreport) | OK | OK | OK | — | OK | OK | F19 | F20 |
| #6 timebasis | OK | OK | — | — | — | OK | F19 | F20 |
| #6a distribuição temporal | OK | OK | — | — | — | OK | F19 | F20 |

> Evidência da 1ª onda (26.26–26.28): AST-equivalence das keywords em
> en/pt-BR/es + presença não-vacua (26.26.2, `ast-equivalence-complemento_test.ts`);
> corpus e2e byte-idêntico ao tj3 (26.26.1, 395 fixtures + goldens
> parser/reports/gantt + snapshots de regressão 26.9); throughput do parser
> baselines em `bench/` (26.26.3, `parse_100`/`parse_1000`, gate `bench:compare`);
> paridade `timebasis`/`charge` default `duration` vs tj3 (26.27,
> `timebasis-parity_golden_test.ts` + `known-divergences.json` + goldens
> `finance-mwe004`/`finance-variations`). Gate de release da 1ª onda (26.28.2):
> `check:all` + golden + corpus verdes (`deno task tests`, **935 passed, 7700
> steps, 0 failed**);
> **Lighthouse + tela de RDO adiados para a 3ª onda** (F20 UI não iniciada —
> âncora explícita, sem `it.ignore` silencioso).

---

### FASE 25 — Temporal API Migration

**Status:** ✅ Concluída (2026-11-30) — 96/96 tarefas.

**Objetivo:** substituir `Date`/`TjTime` no domínio por tipos Temporal explícitos,
com tempo absoluto em `Instant`, valores zonados em `ZonedDateTime`, calendário em
`PlainDate`, horário de trabalho em `PlainTime` e esforço em `Duration`.

**Especificação:** `fase-25-temporal-api.md`.
**Tarefas:** `fase-25-temporal-api-tarefas.md` — 96 tarefas atômicas, TDD e
registro de evidências por tarefa.
**Decisão de arquitetura:** ADR 043, criada antes da implementação.

**Subfases:**
- 25.0 — Baseline e prova de runtime nativo/fallback.
- 25.1 — Adapter Temporal único e primitivas.
- 25.2 — Substituição de `TjTime` e dos internals de timezone.
- 25.3 — Calendário, intervalos meio-abertos e scoreboard.
- 25.4 — Scheduler e modelo de domínio.
- 25.5 — Contabilidade e finanças.
- 25.6 — Relatórios, sheets, Gantt e formatação.
- 25.7 — Parser, envelope JSON e integrações.
- 25.8 — Corte público, remoção de `TjTime` e fechamento.

**Política:** comportamento Temporal corrigido é o único suportado; `.tjp` e o
envelope JSON `execute()` permanecem estáveis. Não haverá fachada pública legada
nem guia público de migração. Goldens corrigidos exigem expectativas revisadas e
não podem ser gerados a partir do Ruby.

**Critério de aceite:** `deno task tests`, `deno task bench:compare` e
`deno task check:web-bundle` passam; smoke da Fase 25 e evidências de fechamento
registradas.

---

## Resumo executivo

| Fase | Pacote | Referências Ruby | Prioridade | Status |
|---|---|---|---|---|
| 1 | workspace | — | Alta | ✅ Concluída |
| 2 | core | TjTime, Interval, IntervalList, WorkingHours, RealFormat | **Crítica** | ✅ Concluída |
| 3 | core | AttributeBase, AttributeDefinition, Attributes, deep_copy | **Crítica** | ✅ Concluída |
| 4 | core | PropertyTreeNode, PropertySet, ScenarioData, Scenario, PTNProxy | **Crítica** | ✅ Concluída |
| 5 | core | Task, Resource, Account, Shift, Report, Project | **Crítica** | ✅ Concluída |
| 6 | core | Scoreboard, Limits, ShiftAssignments, ShiftScenario | **Crítica** | ✅ Concluída |
| 7 | core | TaskScenario, ResourceScenario, Allocation, Booking, TaskDependency | **Crítica** | ✅ Concluída (gap de datas em `Project.schedule()` sobre modelos do parser — ver CURRENT.md) |
| 8 | core | Charge, ChargeSet, AccountCredit, AccountScenario | **Alta** | ✅ Concluída |
| 8.1 | core | — (extensão SyntaxMesh: Material, charge/booking estendidos, tracking) | **Alta** | ✅ Concluída (parser de `material` entregue no Complemento Fase 10) |
| 8.2 | core | — (extensão SyntaxMesh: modelo contábil estendido) | **Alta** | ✅ Concluída |
| 9 | core | Project, TaskJuggler, DataCache, PropertyList, MessageHandler, Log | **Crítica** | ✅ Concluída |
| 10 | core (parser + i18n) | TextParser/*, ProjectFileScanner, ProjectFileParser, TjpSyntaxRules | **Crítica** | ✅ Concluída (2026-10-26) |
| 10-C | core | — (extensões RDO/orçamento/timebasis) | **Alta** | ✅ Concluída (2026-10-27; Blocos C0–C4; adendos nas fases 13/14/16/18/19/20/21 permanecem p/ fases futuras) |
| 11 | core | LogicalExpression, LogicalOperation, LogicalFunction, Query, SimpleQueryExpander | **Crítica** | ✅ Concluída (2026-10-27; motor lógico + Query + expander testados; 11.12/11.13 de queries parcialmente bloqueados — métodos `query_*` concretos dependem de scheduling/finance) |
| 11-C | core | — (extensões: funções/atributos/flags lógicas de material/charge + registrar funções-doc) | **Alta** | 🟡 Em andamento (`fase-11-logical-complemento.md`; 1ª onda 2026-10-27: LC-A/LC-B/LC-D + LF.1. **2ª onda §6.9 executada 2026-10-27**: G1–G5 — `TaskScenario#getAllocatedTime` portado, 10 funções de datas/alocações/material implementadas, `flags` no parser de material habilitado. **§6.10: G1.4 ancorado + review (a)–(g) aplicado** — `Project#dateToIdx` corrigido fiel ao Ruby, semânticas estritas (id inválido, agenda parcial, limiar de alocação); sobem só bloqueios reais ancorados nas Fases 14/16/18/21) |
| 12 | core (richtext) | RichText, RichText/* | **Alta** | ✅ Concluída (2026-10-29, 12.0–12.20; G5 `to_rti`/`to_tjp` re-ancorado e entregue na Fase 14) |
| 13 | core (markdown) | — | Baixa (futuro) | ✅ Concluída (2026-10-29, 13.0–13.13; 13.14 parcial — **13.14.3 → Fases 24 (24.10.8)/19 (OPFS)** e **13.14.4 → Fase 14-C (entregue em `14C.5.1–5.12`)**; re-ancorado 2026-11-03, xray §4/§8) |
| 14 | core (report) | reports/* | **Crítica** | ✅ Concluída (2026-10-31, 14.0–14.24; adendos 14.25/14.26 transferidos p/ Fase 14-C) |
| 14-C | core (report) | MspXmlRE.rb + extensões SyntaxMesh (material/picture/RDO/markdown) | **Alta** | ✅ Concluída (2026-11-01, C0–C12; adendo extra §12 → C13–C17 ✅ 2026-11-02) — inclui o adendo §10: saída markdown `.md` + prefixos `md*report` (C8), `defaultaccount` (C9), `<Baseline>` do MSPDI (C10), unit price por alocação/booking + remoção de `totalquantity` (C11) e auditoria do G1.4 (C12); e o adendo extra §12: booking de estoque ± com chargeset obrigatório (C13), unit price calculado por composição (C14), keywords `effort`/`quantity`/`value` opcionais + `booking charge` no material (C15), turnover com precedência de preço (C16) e registro do comportamento de cenários (C17); da pendência §13.7: colunas de estoque `stockquantity`/`stockcost` nos conteúdos de material (C18, 2026-11-02). Ver tabelas de evidência 14C.8–14C.18 em `fase-14-relatorios-complemento-tarefas.md` |
| 15 | core (report) | Gantt* | **Alta** | ✅ **Concluída (2026-11-03, 15.0–15.14)** — 11 módulos em `gantt/`, golden de 12 charts vs `tj3` real, ADR 028 (xray §5.1) |
| 16 | core | Journal, AlertLevelDefinitions, LeaveList, FileList/StdIoWrapper/UTF8String, query_dashboard | **Alta** | ✅ **Concluída (2026-11-03, 16.0–16.20)** — journal (ADR 029) + leaves + goldens (17 + 19 casos) + `hasalert`/`LogicalFlag` + `query_dashboard`; escopo xray: 16.10 `AlgorithmDiff` **CANCELADO**, 16.9/16.14/16.15 **MOVIDOS** p/ a F22 `doc-core`, 16.7/16.11/16.12 com consumidores F18/F24 |
| 17 | core (report) | XMLDocument, XMLElement, HTMLDocument, HTMLElements, ICalendar | **Média** | ✅ **Concluída (2026-11-04, 17.0–17.17)** — ports reais de `xml/`, `html/`, `ical/`, `painter/` + ADR 038 substituindo os 5 mínimos (`SimpleXMLElement`, `html-shell`, `reports/i-calendar.ts`, `painter-min.ts`, `reports/xml-node.ts`); goldens `html-xml` (25) + `ical` (11); smoke F17 |
| 18 | core (sheets) | TimeSheets, Sheet*, Tj3SheetAppBase + apps de sheets | **Média** | ⬜ Não iniciada (adendos **18.17** e, pós-xray 2026-11-03, **18.18** núcleo dos apps de sheet, **18.19** `dynamicAttributes`/`parseReportAttributes`, **18.20** `MessageHandler#checkLevel`; ADRs **036**/037) |
| 19 | storage | — | **Alta** | ⬜ Não iniciada (adendo 24.14–24.16) |
| 20 | ui + service-worker | — | **Média** | ⬜ Não iniciada (adendo 25.30–25.31) |
| 21 | tests/ | MWEs, TestSuite | **Crítica** | 🟨 Em andamento — **3 ondas** (após 24, após 22, após 20); harness = CLI da Fase 24 (adendo 26.26–26.28); **1ª onda CONCLUÍDA 2026-11-15** (iniciada 2026-11-10): matriz de completude **regenerada** (26.22.9 ✅) + ADRs 033–037 reconciliados (26.22.11 ✅ — `completude-matrix.md` §E) + **remainder 26.0–26.11 + 26.14 + 26.26–26.28 ✅** (ADR 042; corpus 395 fixtures/10 grupos; harness e2e CLI×tj3 byte-idêntico; AST-equivalence ≥30×3; snapshots regressão; coverage ≥85% `coverage.md`; benchmarks + `baseline.json` + gate `bench:compare` >20%; otimização top-3 `performance.md` gantt 3.9×/booking 8.5×; matriz #1–#6a×camadas; `known-divergences` timebasis perweek/length). Gate `deno task tests` **935 passed (7700 steps), 0 failed**. **2ª onda (21²) CONCLUÍDA 2026-11-15** (adendo 26.29–26.33): suite *headless-first* adaptado à extensão VS Code — integração LSP sobre stdio real (superfície §5 completa: didChange full/incremental, didClose, completion/definition/references single+cross-file, symbols/semanticTokens, erro do corpus, pureza stdout), grammar TextMate headless sobre o corpus EN (84 fixtures/20 escopos, golden + snippets), perf lsp-core (`bench/lsp_bench.ts` + baseline, 13 benches, `bench:compare` EXIT=0), manual/help EN (164 keywords + 40 do corpus) + `.vsix` estrutural (2.18 MB < 5 MB, pureza web, injeção de versão) + smoke do bundle construído; gate `deno task tests` **943 passed (7719 steps), 0 failed**; matriz de aceite F21² + F22 §11/§P7 atualizados + ADR 042 (adendo 2ª onda); aceite runtime VS Code: **adendo 26.34 ✅ (2026-11-15)** — com Insiders 1.147 instalado, as 3 âncoras desktop resolvidas via driver de evidência `test:runtime` (fora do gate): Test Runner LSP/comandos (full mode 17 passed, os 9 comandos do manifesto), trust em 2 fases (untrusted → extensão desabilitada; grant → ativa + executa) e clean install do `.vsix` 0.0.2 (suite sobre o artefato instalado, 8 passed); **vscode.dev segue Diferido com âncora** (exige sessão de navegador); Concluídas 110 → 114. **Fronteira:** 26.12/26.13 (segurança/CSP) + 26.15–26.25 (cross-browser/a11y/release) → 3ª onda; Lighthouse + tela de RDO → 3ª onda (F20 UI não iniciada) |
| 22 | tooling (vsextension + `lsp-core` + **`doc-core`** no core) | apps/Tj3Man.rb, UserManual, SyntaxReference, KeywordDocumentation, TjpExample, TernarySearchTree, KateSyntax/VimSyntax | Média | `OK` — **P1 (22.0) aceito 2026-11-11 (ADR 035)**; **P2 concluído 2026-11-11** (kickoff antecipado de P1/P2 autorizado pelo usuário; F21¹ parcial): subfase 22.1b fechada em **106/108 verificadas** (H 6.9/6.10 fora do v1) + `lsp-core` puro entregue (13 módulos de serviço + `registerLspServer` estrutural; cobertura 96,6% linhas; gate `check:lspcore`). **P3 concluído 2026-11-12** (editor foundation: shell 22.2 + grammar 22.3 + transporte 22.4; cobertura lógica pura 99,2% linhas; bundles Web sem `node:`; gate completo 853 passed). **P4 concluído 2026-11-14** (execução/relatórios/UX: daemon 22.5 **execute-based sem delta no core** + reports 22.6 + commands/views/trust 22.7; cobertura lógica pura 98,8% linhas; gate completo 867 passed). **P5 concluído 2026-11-14** (Web/storage: pureza do grafo + escrita disparada pelo usuário `direct`/`stub-first` + resolver de storage + small state em Memento + cenários Web; daemon roteia file/memory pelo resolver reusando o fallback em memória + versionamento do P4; sem IndexedDB/OPFS direto; cobertura lógica pura P5 100% linhas; gate completo 873 passed). **P6 concluído 2026-11-14** (standalone LSP: adapter de transporte movido para o `lsp-core` + pacote independente `packages/lsp` — args puros, bootstrap stdio, bundle executável `dist/syntaxmesh-lsp.js` e smoke de protocolo real JSON-RPC framed; nada importado da extensão; cobertura `packages/lsp/src` 100%; gate completo 876 passed). **P7 concluído 2026-11-14** (packaging/acceptance/handoff — **Fase 22 fechada, P1–P7 OK**): `--version`/`-V` puros no lsp + injeção de versão no build (prepend de `const __APP_VERSION__`, versão do `deno.jsonc` raiz) + shebang executável; `.vsix` via **vsce sob Deno** (`deno task package:vsext`) — `syntaxmesh-vscode-0.0.2.vsix` **2,19 MB < 5 MB**, zip válido + vsixmanifest + inventário limpo; regressão de coerência do manifesto + matriz de aceite §11; cobertura de fechamento `core/src/lsp` 96,4% linhas (≥ 80%) / `vsextension/src` 99,3% (≥ 70%) / `lsp/src` 100%; gate completo **880 passed (7189 steps)**; handoff F21² registrado. Aceite runtime (instalação limpa, Test Runner, vscode.dev) diferido para a **F21²** com âncora explícita (sem VS Code no ambiente); **âncoras desktop resolvidas no adendo F21 26.34 (2026-11-15)** com Insiders 1.147 — vscode.dev segue ancorado. [Plan organized into P1–P7](fase-22-vscode-extension.md#0-major-blocks-and-subblocks): architecture; shared cores; editor/LSP; execution/reports/UX; Web/storage; standalone LSP; packaging/handoff. [Task document](fase-22-vscode-extension-tarefas.md): 22.0 detailed as Bloco A (5/5); 22.1b C–J closed (evidência por tarefa atômica); other unfinished subphases detailed at kickoff. Original IDs and official order unchanged (after 21¹, before 21²/19/20). Daemon/reports reuse F24 `execute`; required contract delta is audited and planned in the F24 addendum, not forked. |
| 23 | core (lexer/parser — extensão TS-only `template`) | — (engine Vento) | Alta | ✅ Concluída (2026-11-06, 23.0–23.8; plano `fase-23-template.md`, ADR 033, referência em `11-referencia-template.md`; 23.7.7 fechada em 2026-11-08 pelo smoke da CLI da F24) |
| 24 | cli (novo pacote `packages/cli`) | apps/Tj3.rb, man/tj3.1 + `apps/Tj3Man.rb` (`syntaxmesh man`) + apps de sheets | **Alta** | 🟨 Em andamento — **1ª onda ✅ (24.0–24.8, 2026-11-08)**; adendos 24.9/24.10 pendentes (após 23, antes de 21¹; plano `fase-24-cli.md`; **nomenclatura própria + extensão única `.smx` e English-first em toda saída da ferramenta — decisões 2026-11-07**, clones de comportamento do tj3 via API `execute`/JSON, `fase-24-cli.md` §1.6/§1.7; **adendos 24.9/24.10** — `syntaxmesh man`, `--freeze*`, `syntaxmesh ts/ss send·receive·summary`, `--report --attr`, consumidores de `FileList`/`StdIoWrapper`/`UTF8String`, imagens 13.14.3 e regressão `format richtext`; âncoras `Fase 24` já no core para `parse/parseFile/parseContent/freeze`; **grupo 5 (nota 2026-11-07)** — refatoramento retroativo das costuras de `FileStore` injetado entregues pela F18/ADR 037 (sheets, `checkTimeSheet`/`checkStatusSheet`) para dados-como-dados na fronteira do `execute`, + relaxação de extensões para `.smx` (24.2.36)) |
| 25 | core + cli + vsextension | Temporal API; ADR 043 | **Crítica** | ✅ **Concluída (2026-11-30)** — 96/96 tarefas; `Date`/`TjTime` substituídos por tipos Temporal explícitos; `TjTime` público e mutação global de fuso removidos; goldens corrigidos (não-Ruby) + smoke F25; gates `deno task tests`/`bench:compare`/`check:web-bundle` verdes; `fase-25-temporal-api.md` + `fase-25-temporal-api-tarefas.md` |

> **Pacotes (ADR 030):** todo o código de fases vive em `packages/core` (parser, i18n, richtext, markdown, report, sheets, journal, storage de nível lógico). `packages/server`, `packages/ui`, `packages/service-worker` são suporte. A coluna "Pacote" acima indica a camada lógica histórica, não um package físico.

> **Fase 10 Complemento (2026-10-26):** especificações em `fase-10-complemento1.md` (#1–#5: journal/note em material/resource/account, `breakdownreport`, RDO com `picture`/`format`/`rdoreport`) e `fase-10-complemento2.md` (#6 `timebasis`, #6a distribuição temporal unificada). Tarefas de fases ≤ 10: `fase-10-complemento-tarefas.md` (Blocos C0–C4). Tarefas de fases futuras: adendos nos respectivos `-tarefas.md`.
> **Fase 10 Complemento 3 (2026-11-06, PLANEJADA):** `fase-10-complemento3.md` — tipo `markdown` em `extend` (atributo dinâmico em Markdown; extensão sem oracle, ADR 039). Tarefas: Bloco **C5** em `fase-10-complemento-tarefas.md` + seção **14C.19** em `fase-14-relatorios-complemento-tarefas.md`. Inclui o fix fiel ao Ruby do tipo `richtext` em `extend` (String → RichText).

> **Fase 11 Complemento (2026-10-27):** `fase-11-logical-complemento.md` — funções/atributos/flags lógicas além do port fiel (14 funções Ruby). Funções viáveis hoje e extensões de flags/atributos de material/charge ficam na Fase 11; funções que exigem scheduling/financeiro são **registradas** (nome+aridade+i18n+stub) aqui e **avaliadas** nas Fases 7/8; a **aplicação** de `hidematerial`/`rollupmaterial`/`hidepicture` + verificação de hide/rollup de task/resource/account vira o adendo **14.26** na Fase 14.

> **Varredura xray Ruby↔TS (2026-11-03):** `docs/syntaxmesh/xray.md` é o inventário
> file-a-file e método-a-método do fonte TJ 3.8.4 contra o port. As decisões de escopo
> tomadas a partir dela estão consolidadas no **§8 (“Resolução”)** daquele arquivo e já
> refletem nas linhas de status acima: **F22** ganha o `doc-core` inteiro (22.1b);
> **F24** empacota `syntaxmesh man`/apps de sheets/dynamicAttributes/freeze e recebe as âncoras
> de `parse*`; **F18** ganha 18.18/18.19/18.20 e os ADRs 036/037; **F16** cancela
> 16.10 (`AlgorithmDiff`, DEAD), move 16.9/16.14/16.15 e passa a ser a dona de
> `query_dashboard`; **13.14.3/13.14.4** vão para F24/F19 e F14-C. A matriz de
> completude será **regenerada na 1ª onda da Fase 21** (§5.5).
