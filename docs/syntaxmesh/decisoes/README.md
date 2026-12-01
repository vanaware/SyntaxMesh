# Decisões Arquitetônicas (ADR)

Este diretório armazena **Architecture Decision Records (ADRs)** — decisões técnicas importantes que afetam a arquitetura, design ou processo do SyntaxMesh.

## Quando criar um ADR

Crie um ADR quando a decisão:

- Afeta múltiplos pacotes ou camadas (Core, Parser, Report, Storage, UI)
- Envolve trade-offs não triviais (performance vs. simplicidade, compatibilidade vs. inovação)
- Define convenções que outros desenvolvedores devem seguir
- Resolve um bug difícil ou comportamento inesperado
- Introduz ou remove uma dependência significativa
- Altera o formato de dados, API pública ou contrato entre módulos

## Formato do arquivo

Nome: `NNN-titulo-kebab-case.md` (ex: `001-core-independente-do-dom.md`)

Estrutura:

```markdown
# Título da Decisão

## Contexto

Qual o problema ou oportunidade que motivou esta decisão?
Quais foram as alternativas consideradas?

## Decisão

O que foi decidido? Seja específico e acionável.

## Consequências

### Positivas

- Benefício 1
- Benefício 2

### Negativas / Riscos

- Custo/Trade-off 1
- Mitigação planejada

### Neutras / Observações

- Detalhe de implementação
- Referência a issues, PRs ou discussões relacionadas

---

**Status:** Aceito / Proposto / Obsoleto / Substituído por NNN
**Data:** YYYY-MM-DD
**Autor(es):** Nome(s)
```

## Lista de ADRs

## Lista de ADRs

| ID  | Título                                                                                       | Status    | Data       |
| --- | -------------------------------------------------------------------------------------------- | --------- | ---------- |
| 001 | Core independente de DOM e Storage                                                           | Aceito    | 2026-09-08 |
| 002 | Parser isolado da lógica de UI                                                               | Aceito    | 2026-09-08 |
| 003 | Storage não contamina Core                                                                   | Aceito    | 2026-09-08 |
| 004 | Idioma não contamina Core (AST canônica)                                                     | Aceito    | 2026-09-08 |
| 005 | Stack: TypeScript + Deno + Browser only                                                      | Aceito    | 2026-09-08 |
| 006 | Build pipeline: deno task build / dev / export / taskjuggler                                 | Aceito    | 2026-09-08 |
| 007 | Workspace Deno com packages independentes                                                    | Aceito    | 2026-09-08 |
| 008 | Biblioteca de testes: `@std/testing/bdd` padrão                                              | Aceito    | 2026-09-08 |
| 009 | RichText mantido, Markdown futuro                                                            | Aceito    | 2026-09-11 |
| 010 | worker-db centraliza storage                                                                 | Aceito    | 2026-09-11 |
| 011 | Port fiel do TaskJuggler                                                                     | Aceito    | 2026-09-11 |
| 012 | TjTime em TypeScript                                                                         | Aceito    | 2026-09-11 |
| 013 | Flag global `compat.keepRubyBugs` para bugs do Ruby                                          | Aceito    | 2026-09-12 |
| 014 | Attribute mode global em TypeScript                                                          | Aceito    | 2026-09-12 |
| 015 | Metaprogramação em PropertyTreeNode                                                          | Aceito    | 2026-09-12 |
| 016 | Pré-carregamento de atributos em `*Scenario`                                                 | Aceito    | 2026-10-01 |
| 017 | Scoreboard bit encoding em TypeScript                                                        | Concluído | 2026-10-04 |
| 018 | Heurística do scheduler TaskJuggler                                                          | Concluído | 2026-10-05 |
| 019 | Modelo financeiro em TypeScript                                                              | Concluída | 2026-10-11 |
| 020 | Modelo Contábil Estendido                                                                    | Conclida  | 2026-10-15 |
| 021 | Orquestrador e pipeline de scheduling                                                        | Concluído | 2026-10-18 |
| 022 | FSM do TextParser compilado em runtime                                                       | Aceito    | 2026-10-23 |
| 023 | i18n de keywords via LanguageRegistry                                                        | Aceito    | 2026-10-23 |
| 024 | Expressões lógicas sem precedência                                                           | Aceito    | 2026-10-27 |
| 025 | RichText e function handlers                                                                 | Aceito    | 2026-10-28 |
| 026 | Markdown como formato going-forward                                                          | Aceito    | 2026-10-29 |
| 027 | Reports no browser: retorno de strings                                                       | Aceito    | 2026-10-30 |
| 028 | Gantt HTML+CSS                                                                               | Aceito    | 2026-11-03 |
| 029 | Journal e AlertLevel em TypeScript                                                           | Aceito    | 2026-11-03 |
| 030 | Arquitetura simplificada: todo código principal em `packages/core`                           | Aceito    | 2026-10-24 |
| 031 | Modelo Contábil Estendido (repete 020; ver arquivo)                                          | Proposto  | —          |
| 032 | Gate de saída para Fase 13 e política de stubs                                               | Aceito    | 2026-10-28 |
| 033 | Elemento `template` (Vento) como extensão de linguagem                                       | Aceito    | 2026-11-06 |
| 034 | CLI multi-runtime (`packages/cli`) + API de execução `execute`                               | Aceito    | 2026-11-07 |
| 035 | Extensão VS Code + lsp-core (Fase 22)                                                        | Aceito    | 2026-11-11 |
| 036 | Sheets sem SMTP: sender devolve o **texto do email**, receiver consome **texto de mensagem** | Aceito    | 2026-11-05 |
| 037 | Injeção de `FileStore`/`KeyValueStore` no core                                               | Aceito    | 2026-11-05 |
| 038 | Substituição de XML/HTML/ICalendar/Painter mínimos (Fase 17)                                 | Aceito    | 2026-11-04 |
| 039 | Tipo `markdown` em `extend` (extensão SyntaxMesh — 10-C Bloco C5 / 14C.19)                   | Aceito    | 2026-11-06 |
| 040 | Versão única: `version.ts` gerado pelo buildit, `VERSION` no barril do pacote                | Aceito    | 2026-11-08 |
| 041 | Gate de documentação (`lint:doc`) de `deno doc --lint` como ratchet                          | Aceito    | 2026-11-08 |
| 042 | Estratégia de validação (Fase 21 — 3 ondas; goldens tj3 × CLI, corpus, divergências)         | Aceito    | 2026-11-15 |
| 043 | [Temporal API Migration (Fase 25)](043-temporal-api.md)                                      | Aceito    | 2026-11-28 |

> **Reserva de números (decisão 2026-11-03 — `docs/syntaxmesh/xray.md` §5.3):**
> 029–032 existem (`029-journal-alertlevel.md`, entregue na Fase 16 em
> 2026-11-03). **033** (`033-elemento-template.md`) foi entregue na Fase 23
> (2026-11-06); **034** (`034-cli-multiruntime.md`) foi entregue na Fase 24
> (2026-11-07); **035** (`035-extensao-vscode.md`) foi entregue na Fase 22
> (2026-11-11, kickoff antecipado de P1/P2 autorizado pelo usuário).
> **036** (`036-sheets-sem-smtp.md`) e **037**
> (`037-filestore-injection.md`) foram entregues na Fase 18 (2026-11-05).
> **038** (`038-substituicao-xml.md`) foi entregue na Fase 17 (2026-11-04).
> **039** (`039-extend-markdown.md`) aberta em 2026-11-06 e **aceita** no mesmo
> dia (implementada nos Blocos C5/14C.19 — fixtures + testes verdes).
> **040** (`040-versao-unica.md`) aceita em 2026-11-08: a versão definitiva só
> existe no bundle do buildit, então só o `deno.jsonc` da raiz e o
> `version.ts` gerado tomam partido dela — testes e goldens não.
> **041** (`041-gate-lint-doc.md`) aceita em 2026-11-08: o `lint:doc:all` passou
> a medir `deno doc --lint` das entradas publicadas, com teto por pacote em
> `scripts/lint-doc-baseline.json`; é o que faz o composite `deno task tests`
> fechar ponta a ponta.
> **042** (`042-estrategia-validacao.md`) aceita em 2026-11-15 (Fase 21, 1ª
> onda): o "ADR 033" previsto no plano original da Fase 21 foi ocupado pelo
> template (F23); a estratégia de validação assume o próximo livre. **Adendo
> 2ª onda (2026-11-15, 26.33.1):** estratégia _headless-first_ + política de
> âncora para o aceite runtime VS Code (sem número novo). **Adendo 26.34
> (2026-11-15):** âncoras runtime desktop resolvidas com Insiders 1.147
> (driver de evidência `test:runtime` via Deno npm:); vscode.dev segue
> ancorado (sem número novo).
> **Nunca renumerar ADRs existentes** — os arquivos 027/028
> já commitados são referência histórica; ao criar um ADR, conferir antes esta
> tabela e usar o próximo número livre. A cadeia 034–037 foi **reconciliada na
> 1ª onda da Fase 21 (2026-11-10)** — ver
> `docs/syntaxmesh/fases/completude-matrix.md` §Seção E. **035 foi aberto em
> 2026-11-11** (Fase 22, kickoff antecipado de P1/P2 autorizado pelo usuário);
> se alguém precisar de número antes, usa o próximo livre e atualiza esta
> tabela.

> **Nota:** Manter esta tabela atualizada manualmente ou via script ao adicionar novos ADRs.
