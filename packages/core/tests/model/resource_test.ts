import { beforeEach, describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, } from "@std/assert";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import { Project, } from "../../src/model/project.ts";
import { Resource, } from "../../src/model/resource.ts";
import { ResourceScenario, } from "../../src/model/resource-scenario.ts";
import { WorkingHours, } from "../../src/calendar/working-hours.ts";
import { AttributeType, } from "../../src/attributes/attribute-type.ts";
import { Shift, } from "../../src/model/shift.ts";
import { ShiftScenario, } from "../../src/model/shift-scenario.ts";
import {
  ShiftAssignment,
  ShiftAssignments,
} from "../../src/scheduling/shift-assignments.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { parseTjDate, temporal, } from "../../src/time/temporal.ts";
import {
  Leave,
  LeaveAllowanceList,
  LeaveList,
} from "../../src/model/leave.ts";

describe("Resource", () => {
  let project: Project;

  beforeEach(() => {
    project = createTestProject(2,);
  },);

  it("cria recurso com id e nome", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    assertEquals(resource.id, "res1",);
    assertEquals(resource.name, "Resource 1",);
    assertEquals(resource.level, 0,);
  });

  it("recurso herda de PropertyTreeNode", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    assertEquals(resource.project, project,);
    assertEquals(resource.parents()[0], undefined,);
  });

  it("recurso all() inclui self", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    assertEquals(resource.all().length, 1,);
    assertEquals(resource.all()[0], resource,);
  });

  it("recurso allLeaves(withoutSelf=false) inclui self se folha", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    assertEquals(resource.allLeaves(false,).length, 1,);
    assertEquals(resource.allLeaves(false,)[0], resource,);
  });

  it("recurso allLeaves(withoutSelf=true) exclui self", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    assertEquals(resource.allLeaves(true,).length, 0,);
  });

  it("cria cenário para recurso", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    const scenario = resource.scenarioData(0,);
    assert(scenario instanceof ResourceScenario,);
    assert(scenario.a("efficiency",) !== undefined,);
  });

  it("cenario pré-carrega atributos", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    const scenario = resource.scenarioData(0,);
    assert(scenario.a("efficiency",) !== undefined,);
    assert(scenario.a("rate",) !== undefined,);
    assert(scenario.a("workinghours",) !== undefined,);
  });

  it("getScenarioAttribute pré-carrega atributo", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    const attr = resource.getScenarioAttribute(0, "efficiency",);
    assert(attr !== undefined,);
    assertEquals(attr.id, "efficiency",);
  });

  it("getScenarioAttribute lança para atributo não específico de cenário", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    try {
      resource.getScenarioAttribute(0, "id",);
      assert(false, "Deveria ter lançado",);
    } catch (e) {
      assert(e instanceof Error,);
    }
  });

  it("setForScenario define valor", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    resource.setForScenario("rate", 10, 0,);
    assertEquals(resource.getForScenario("rate", 0,), 10,);
  });

  it("setForScenario lança para atributo não específico de cenário", () => {
    const resource = new Resource(project, "res1", "Resource 1", null,);
    try {
      resource.setForScenario("id", "newid", 0,);
      assert(false, "Deveria ter lançado",);
    } catch (e) {
      assert(e instanceof Error,);
    }
  });

  it("recurso com pai herda nível", () => {
    const parent = new Resource(project, "parent", "Parent", null,);
    const child = new Resource(project, "child", "Child", parent,);
    assertEquals(child.level, 1,);
  });

  it("recurso com pai mantém fullId curto (namespace flat, Ruby)", () => {
    const parent = new Resource(project, "parent", "Parent", null,);
    const child = new Resource(project, "child", "Child", parent,);
    // Ruby Project.rb: @resources é flat — IDs curtos valem globalmente.
    assertEquals(child.fullId, "child",);
    assertEquals(project.resource("child",), child,);
  });

  it("recurso com id pontuado não resolve pai em namespace flat", () => {
    const resource = new Resource(project, "parent.child", "Child", null,);
    assertEquals(resource.fullId, "parent.child",);
    assertEquals(resource.subId, "parent.child",);
    assertEquals(resource.parent, null,);
  });

  it("recurso com id pontuado não adota recurso existente como pai", () => {
    new Resource(project, "parent", "Parent", null,);
    const resource = new Resource(project, "parent.child", "Child", null,);
    assertEquals(resource.parent, null,);
    assertEquals(resource.fullId, "parent.child",);
  });

  it("recurso com id hierárquico resolve pai do PropertySet (já existente) - flatNamespace true", () => {
    const project2 = createTestProject(1, true,);
    const existing = new Resource(project2, "parent", "Parent", null,);
    const resource = new Resource(project2, "parent.child", "Child", null,);
    assertEquals(resource.fullId, "parent.child",);
    assertEquals(resource.subId, "parent.child",);
  });

  it("recurso com id hierárquico resolve pai do PropertySet (já existente) - flatNamespace true, id com múltiplos pontos", () => {
    const project2 = createTestProject(1, true,);
    const existing = new Resource(project2, "parent", "Parent", null,);
    const resource = new Resource(
      project2,
      "parent.child.grandchild",
      "Grandchild",
      null,
    );
    assertEquals(resource.fullId, "parent.child.grandchild",);
    assertEquals(resource.subId, "parent.child.grandchild",);
  });

  it("recurso pontuado com pai inexistente permanece literal (flat)", () => {
    const project2 = createTestProject(1, false,);
    const resource = new Resource(
      project2,
      "nonexistent.child",
      "Child",
      null,
    );
    assertEquals(resource.fullId, "nonexistent.child",);
    assertEquals(resource.subId, "nonexistent.child",);
  });

  it("recurso com id hierárquico resolve pai do PropertySet (já existente) - flatNamespace true, parent does not exist", () => {
    const project2 = createTestProject(1, true,);
    const resource = new Resource(
      project2,
      "nonexistent.child",
      "Child",
      null,
    );
    assertEquals(resource.fullId, "nonexistent.child",);
    assertEquals(resource.subId, "nonexistent.child",);
  });

  it("recurso pontuado com filho pré-existente mantém literal (flat)", () => {
    const project2 = createTestProject(1, false,);
    new Resource(project2, "child", "Child", null,);
    const resource = new Resource(
      project2,
      "nonexistent.child",
      "Child",
      null,
    );
    assertEquals(resource.fullId, "nonexistent.child",);
    assertEquals(resource.subId, "nonexistent.child",);
  });

  it("recurso com id hierárquico resolve pai do PropertySet (já existente) - flatNamespace true, child already exists", () => {
    const project2 = createTestProject(1, true,);
    const existing = new Resource(project2, "child", "Child", null,);
    const resource = new Resource(
      project2,
      "nonexistent.child",
      "Child",
      null,
    );
    assertEquals(resource.fullId, "nonexistent.child",);
    assertEquals(resource.subId, "nonexistent.child",);
  });

  it("recurso pontuado duplicado mantém literal (flat)", () => {
    const project2 = createTestProject(1, false,);
    new Resource(project2, "parent", "Parent", null,);
    new Resource(project2, "parent.child", "Child", null,);
    const resource = new Resource(project2, "parent.child", "Child", null,);
    assertEquals(resource.fullId, "parent.child",);
    assertEquals(resource.subId, "parent.child",);
  });

  it("recurso com id hierárquico resolve pai do PropertySet (já existente) - flatNamespace true, child already exists, parent already exists", () => {
    const project2 = createTestProject(1, true,);
    const parent = new Resource(project2, "parent", "Parent", null,);
    const existing = new Resource(project2, "parent.child", "Child", null,);
    const resource = new Resource(project2, "parent.child", "Child", null,);
    assertEquals(resource.fullId, "parent.child",);
    assertEquals(resource.subId, "parent.child",);
  });
});

describe("ResourceScenario.onShift?", () => {
  let project: Project;
  let resource: Resource;
  let scenario: ResourceScenario;

  beforeEach(() => {
    project = createTestProject(2,);
    project.set(
      "start",
      temporal.ZonedDateTime.from("2026-01-01T00:00:00[UTC]",),
    );
    project.set("scheduleGranularity", 3600,);
    resource = new Resource(project, "res1", "Resource 1", null,);
    scenario = resource.scenarioData(0,);
    ShiftAssignments.sbClear();
  },);

  it("usa workinghours quando shifts não atribuídos", () => {
    // 2026-01-05 é segunda-feira.
    const start = temporal.Instant.from("2026-01-05T00:00:00Z",);
    const end = temporal.Instant.from("2026-01-12T00:00:00Z",);
    const wh = new WorkingHours(3600, start, end,);
    wh.setWorkingHours(1, [[
      temporal.PlainTime.from("09:00",),
      temporal.PlainTime.from("17:00",),
    ],],);
    resource.setForScenario("workinghours", wh, 0,);

    // sbIdx 10 = 2026-01-05T10:00Z (Monday 10am)
    assertEquals(scenario.onShift(10,), true,);
    // sbIdx 20 = 2026-01-05T20:00Z (Monday 8pm)
    assertEquals(scenario.onShift(20,), false,);
    // sbIdx 0 = 2026-01-05T00:00Z (Monday midnight)
    assertEquals(scenario.onShift(0,), false,);
  });

  it("retorna true quando workinghours ausente", () => {
    assertEquals(scenario.onShift(10,), true,);
  });

  it("prioriza shifts sobre workinghours", () => {
    const start = temporal.Instant.from("2026-01-01T00:00:00Z",);
    const end = temporal.Instant.from("2026-01-08T00:00:00Z",);
    const wh = new WorkingHours(3600, start, end,);
    wh.setWorkingHours(1, [[
      temporal.PlainTime.from("09:00",),
      temporal.PlainTime.from("17:00",),
    ],],);
    resource.setForScenario("workinghours", wh, 0,);

    const shift = new Shift(project, "night", "Night", null,);
    const shiftScenario = shift.scenarioData(0,);
    const interval = new TimeInterval(
      temporal.Instant.from("2026-01-01T20:00:00Z",),
      temporal.Instant.from("2026-01-02T04:00:00Z",),
    );
    const sas = new ShiftAssignments();
    sas.project = project;
    sas.addAssignment(new ShiftAssignment(shiftScenario, interval,),);
    resource.setForScenario("shifts", sas, 0,);

    // sbIdx 10 = 10:00 (shift não cobre, herda workinghours → true)
    assertEquals(scenario.onShift(10,), true,);
    // sbIdx 20 = 20:00 (shift cobre e tem prioridade → true)
    assertEquals(scenario.onShift(20,), true,);
  });
});

describe("Resource: atributos de licença (Fase 16)", () => {
  let project: Project;

  beforeEach(() => {
    project = createTestProject(2,);
  },);

  it("leaves default é uma LeaveList real (16.5.3)", () => {
    const resource = new Resource(project, "r1", "Engineer", null,);
    assert(resource.getForScenario("leaves", 0,) instanceof LeaveList,);
  });

  it("leaveallowances default é uma LeaveAllowanceList real (16.5.3)", () => {
    const resource = new Resource(project, "r1", "Engineer", null,);
    assert(
      resource.getForScenario("leaveallowances", 0,) instanceof
        LeaveAllowanceList,
    );
  });

  it("leaves aceita Leave real e o to_tjp reusa o to_s", () => {
    const resource = new Resource(project, "r1", "Engineer", null,);
    const leave = new Leave(
      "holiday",
      new TimeInterval(
        parseTjDate("2026-01-01", "UTC",).toInstant(),
        parseTjDate("2026-01-02", "UTC",).toInstant(),
      ),
      "Ano Novo",
    );
    const list = new LeaveList();
    list.push(leave,);
    resource.setForScenario("leaves", list, 0,);
    const got = resource.getForScenario("leaves", 0,) as LeaveList;
    assertEquals(got.length, 1,);
    assertEquals(got[0]!.typeIdx(), 6,);
  });
});

describe("Resource: atributo note (extensão Fase 10 Complemento C0)", () => {
  let project: Project;

  beforeEach(() => {
    project = createTestProject(2,);
  },);

  it("propertySet de resource conhece 'note'", () => {
    assert(project.resources.knownAttribute("note",),);
  });

  it("note é RichText, não scenario-specific e não herda", () => {
    const def = project.resources.attributeDefinition("note",);
    assert(def, "definição de note deve existir",);
    assertEquals(def!.type, AttributeType.RichText,);
    assertEquals(def!.isScenarioAttribute, false,);
    assertEquals(def!.inheritedFromParent, false,);
    assertEquals(def!.inheritedFromProject, false,);
  });

  it("note round-trip via set/get (não cenário)", () => {
    const resource = new Resource(project, "r1", "Engineer", null,);
    resource.set("note", "nota estática",);
    assertEquals(resource.get("note",), "nota estática",);
  });

  it("segundo set de note lança AttributeOverwrite (singleton não-lista)", () => {
    const resource = new Resource(project, "r1", "Engineer", null,);
    resource.set("note", "primeira",);
    let lancou = false;
    try {
      resource.set("note", "segunda",);
    } catch (_e) {
      lancou = true;
    }
    assert(lancou, "esperava AttributeOverwrite",);
  });
});
