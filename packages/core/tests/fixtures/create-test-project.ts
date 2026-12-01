import { Project, } from "../../src/model/project.ts";
import { Scenario, } from "../../src/model/scenario.ts";
import { temporal, } from "../../src/time/temporal.ts";

/**
 * Cria um projeto real para testes.
 *
 * @param scenarioCount - número de cenários (padrão 1)
 * @param flatNamespace - se true, PropertySets usam namespace plano
 * @returns Projeto real com todas as entidades registradas
 */
export function createTestProject(
  scenarioCount: number = 1,
  flatNamespace: boolean = false,
): Project {
  const project = new Project(
    "test",
    "Test Project",
    "0.0.0-test",
    flatNamespace,
    {
      timezone: "UTC",
      clock: () => temporal.Instant.from("2026-01-01T00:00:00Z",),
    },
  );

  // Configura defaults para start/end/now/scheduleGranularity
  project.set(
    "start",
    temporal.ZonedDateTime.from("2026-01-01T00:00:00Z[UTC]",),
  );
  project.set(
    "end",
    temporal.ZonedDateTime.from("2026-12-31T00:00:00Z[UTC]",),
  );
  project.set(
    "now",
    temporal.Instant.from("2026-01-01T00:00:00Z",),
  );
  project.set("scheduleGranularity", 3600,);

  // Adiciona cenários extras além do cenário "plan" padrão
  for (let i = 1; i < scenarioCount; i++) {
    const scenario = new Scenario(
      project,
      `scenario${i}`,
      `Scenario ${i}`,
      null,
    );
    // O Scenario é automaticamente registrado em project.scenarios via PropertyTreeNode constructor
  }

  return project;
}
