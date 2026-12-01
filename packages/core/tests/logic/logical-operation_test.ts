/**
 * Testes BDD de `LogicalOperation` (Fase 11.1).
 *
 * Cobre estrutura, `eval` (dispatch por operador), coerções (pelo tipo do
 * `operand1`), lazy `&`/`|` e `to_s`.
 *
 * @see docs/taskjuggler/lib/taskjuggler/LogicalOperation.rb
 */
import { describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, assertThrows, } from "@std/assert";
import { LogicalOperation, } from "../../src/logic/logical-operation.ts";
import { LogicalExpression, } from "../../src/logic/logical-expression.ts";
import { Project, } from "../../src/model/project.ts";
import { Query, } from "../../src/query/query.ts";
import { temporal, } from "../../src/time/temporal.ts";
import { TjError, } from "../../src/model/errors.ts";

/** Avalia uma operação isolada dentro de uma `LogicalExpression` mínima. */
function evalOp(op: LogicalOperation, project?: Project,): unknown {
  const expr = new LogicalExpression(op,);
  expr.query = project ? new Query({ project, },) : null;
  return op.eval(expr,);
}

/** Folga que conta quantas vezes foi avaliada (teste de short-circuit). */
class CountingLeaf {
  calls = 0;
  constructor(private readonly value: unknown,) {}
  eval(_expr: LogicalExpression,): unknown {
    this.calls++;
    return this.value;
  }
  to_s(_query: unknown,): string {
    return String(this.value,);
  }
}

describe("LogicalOperation", () => {
  describe("estrutura (11.1.1)", () => {
    it("só operand1: operator/operand2 são null", () => {
      const op = new LogicalOperation(5,);
      assertEquals(op.operand1, 5,);
      assertEquals(op.operator, null,);
      assertEquals(op.operand2, null,);
    });
    it("operand1 + operator", () => {
      const op = new LogicalOperation(5, "~",);
      assertEquals(op.operator, "~",);
      assertEquals(op.operand2, null,);
    });
    it("operand1 + operator + operand2", () => {
      const op = new LogicalOperation(5, ">", 3,);
      assertEquals(op.operator, ">",);
      assertEquals(op.operand2, 3,);
    });
  });

  describe("eval: operator null (11.1.2.2)", () => {
    it("retorna primitivo direto", () => {
      assertEquals(evalOp(new LogicalOperation(7,),), 7,);
    });
    it("avalia nó com eval()", () => {
      const leaf = new CountingLeaf(42,);
      assertEquals(evalOp(new LogicalOperation(leaf,),), 42,);
      assertEquals(leaf.calls, 1,);
    });
    it("retorna string direto", () => {
      assertEquals(evalOp(new LogicalOperation("oi",),), "oi",);
    });
  });

  describe("eval: negação ~ (11.1.2.3)", () => {
    it("~ de número não-zero é false", () => {
      assertEquals(evalOp(new LogicalOperation(1, "~",),), false,);
    });
    it("~ de zero é true", () => {
      assertEquals(evalOp(new LogicalOperation(0, "~",),), true,);
    });
    it("~ de string vazia é true", () => {
      assertEquals(evalOp(new LogicalOperation("", "~",),), true,);
    });
    it("~ de ZonedDateTime é false", () => {
      const value = temporal.ZonedDateTime.from("2026-01-01T00:00:00Z[UTC]",);
      assertEquals(evalOp(new LogicalOperation(value, "~",),), false,);
    });
  });

  describe("eval: comparações binárias (11.1.2.4)", () => {
    it("> numérica", () => {
      assertEquals(evalOp(new LogicalOperation(5, ">", 3,),), true,);
      assertEquals(evalOp(new LogicalOperation(3, ">", 5,),), false,);
    });
    it(">= numérica (igualdade)", () => {
      assertEquals(evalOp(new LogicalOperation(5, ">=", 5,),), true,);
      assertEquals(evalOp(new LogicalOperation(4, ">=", 5,),), false,);
    });
    it("= numérica", () => {
      assertEquals(evalOp(new LogicalOperation(5, "=", 5,),), true,);
      assertEquals(evalOp(new LogicalOperation(5, "=", 6,),), false,);
    });
    it("< numérica", () => {
      assertEquals(evalOp(new LogicalOperation(3, "<", 5,),), true,);
    });
    it("<= numérica", () => {
      assertEquals(evalOp(new LogicalOperation(5, "<=", 5,),), true,);
      assertEquals(evalOp(new LogicalOperation(6, "<=", 5,),), false,);
    });
    it("!= numérica", () => {
      assertEquals(evalOp(new LogicalOperation(5, "!=", 6,),), true,);
      assertEquals(evalOp(new LogicalOperation(5, "!=", 5,),), false,);
    });
    it("compara ZonedDateTime pelo instante absoluto", () => {
      const ny = temporal.ZonedDateTime.from(
        "2026-06-01T09:00:00-04:00[America/New_York]",
      );
      const utc = temporal.ZonedDateTime.from("2026-06-01T13:00:00Z[UTC]",);
      assertEquals(evalOp(new LogicalOperation(ny, "=", utc,),), true,);
      assertEquals(evalOp(new LogicalOperation(ny, "<", utc,),), false,);
      assertEquals(evalOp(new LogicalOperation(ny, ">", utc,),), false,);
    });
  });

  describe("eval: lazy & / | (11.1.2.5-6)", () => {
    it("& não avalia operand2 se operand1 é false", () => {
      const left = new CountingLeaf(0,); // false
      const right = new CountingLeaf(1,);
      const op = new LogicalOperation(left, "&", right,);
      assertEquals(evalOp(op,), false,);
      assertEquals(left.calls, 1,);
      assertEquals(right.calls, 0,);
    });
    it("& avalia operand2 se operand1 é true", () => {
      const left = new CountingLeaf(1,);
      const right = new CountingLeaf(0,);
      assertEquals(evalOp(new LogicalOperation(left, "&", right,),), false,);
      assertEquals(right.calls, 1,);
    });
    it("| não avalia operand2 se operand1 é true", () => {
      const left = new CountingLeaf(1,);
      const right = new CountingLeaf(0,);
      assertEquals(evalOp(new LogicalOperation(left, "|", right,),), true,);
      assertEquals(right.calls, 0,);
    });
    it("| avalia operand2 se operand1 é false", () => {
      const left = new CountingLeaf(0,);
      const right = new CountingLeaf(1,);
      assertEquals(evalOp(new LogicalOperation(left, "|", right,),), true,);
      assertEquals(right.calls, 1,);
    });
  });

  describe("eval: operador desconhecido (11.1.2.7)", () => {
    it("lança erro via expr.error", () => {
      const op = new LogicalOperation(1, "?", 2,);
      assertThrows(
        () => evalOp(op,),
        TjError,
      );
    });
  });

  describe("coerções (11.1.3)", () => {
    it("coerção de comparação é pelo tipo do operand1", () => {
      // operand1 número, operand2 string "3" → coerceNumber("3")=3 → 3=3
      assertEquals(evalOp(new LogicalOperation(3, "=", "3",),), true,);
      // operand1 string, operand2 número 5 → coerceString(5)="5"
      assertEquals(evalOp(new LogicalOperation("5", "=", 5,),), true,);
    });
    it("coerceString aceita ZonedDateTime via representação canônica", () => {
      const t = temporal.ZonedDateTime.from("2026-01-01T00:00:00Z[UTC]",);
      const op = new LogicalOperation("x", "=", t,);
      // operand1 string → coerção string do ZonedDateTime (não deve lançar)
      assertEquals(evalOp(op,), false,);
    });
    it("operand1 booleano em binária é erro", () => {
      assertThrows(
        () => evalOp(new LogicalOperation(true, "=", 1,),),
        TjError,
      );
    });
    it("coerceNumber de ZonedDateTime é erro", () => {
      const t = temporal.ZonedDateTime.from("2026-01-01T00:00:00Z[UTC]",);
      assertThrows(
        () => evalOp(new LogicalOperation(1, "=", t,),),
        TjError,
      );
    });
    it("coerceTime converte string no timezone do projeto", () => {
      const project = new Project("logic", "Logic", "1.0", false, {
        timezone: "America/New_York",
      },);
      const beforeLocalMidnight = temporal.ZonedDateTime.from(
        "2025-12-31T23:00:00-05:00[America/New_York]",
      );
      assertEquals(
        evalOp(
          new LogicalOperation(beforeLocalMidnight, ">", "2026-01-01",),
          project,
        ),
        false,
      );
      assertEquals(
        evalOp(
          new LogicalOperation(beforeLocalMidnight, "<", "2026-01-01",),
          project,
        ),
        true,
      );
    });
    it("rejeita um operando temporal não canônico", () => {
      const canonical = temporal.ZonedDateTime.from(
        "2026-01-01T00:00:00Z[UTC]",
      );
      const legacy = new Date(canonical.toInstant().epochMilliseconds,);

      assertThrows(
        () => evalOp(new LogicalOperation(legacy, "=", canonical,),),
        TjError,
      );
    });
  });

  describe("to_s (11.1.4)", () => {
    it("operand1 sem operador", () => {
      assertEquals(new LogicalOperation(5,).to_s(null,), "5",);
    });
    it("unário: operador + operand", () => {
      assertEquals(new LogicalOperation(5, "~",).to_s(null,), "~5",);
    });
    it("binário: (a op b)", () => {
      assertEquals(new LogicalOperation(5, ">", 3,).to_s(null,), "(5 > 3)",);
    });
    it("string é entre aspas", () => {
      assertEquals(
        new LogicalOperation("oi", "=", "oi",).to_s(null,),
        "('oi' = 'oi')",
      );
    });
  });

  describe("operações compostas", () => {
    it("(5 > 3) & (2 < 4) é true", () => {
      const a = new LogicalOperation(5, ">", 3,);
      const b = new LogicalOperation(2, "<", 4,);
      const and = new LogicalOperation(a, "&", b,);
      assert(evalOp(and,) === true,);
    });
  });
});
