import { beforeEach, describe, it, } from "@std/testing/bdd";
import { assert, assertEquals, } from "@std/assert";
import { createTestProject, } from "../fixtures/create-test-project.ts";
import { Project, } from "../../src/model/project.ts";
import { Resource, } from "../../src/model/resource.ts";
import { Task, } from "../../src/model/task.ts";
import { Booking, Overtime, Sloppy, } from "../../src/scheduling/booking.ts";
import { TimeInterval, } from "../../src/time/time-interval.ts";
import { temporal, } from "../../src/time/temporal.ts";
import { SourceFileInfo, } from "../../src/source-file-info.ts";

describe("Booking", () => {
  let project: Project;
  let r1: Resource;
  let t1: Task;

  beforeEach(() => {
    project = createTestProject(1,);
    r1 = new Resource(project, "r1", "Resource 1", null,);
    t1 = new Task(project, "t1", "Task 1", null,);
  },);

  describe("Overtime type", () => {
    it("é um número", () => {
      const val: Overtime = 0;
      assertEquals(typeof val, "number",);
    });
  });

  describe("Sloppy type", () => {
    it("é um número", () => {
      const val: Sloppy = 0;
      assertEquals(typeof val, "number",);
    });
  });

  describe("constructor", () => {
    it("cria Booking com resource, task e intervals", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      assertEquals(booking.resource, r1,);
      assertEquals(booking.task, t1,);
      assertEquals(booking.intervals.length, 1,);
      assertEquals(booking.sourceFileInfo, null,);
      assertEquals(booking.overtime, 0,);
      assertEquals(booking.sloppy, 0,);
    });

    it("aceita múltiplos intervals", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv1 = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const iv2 = new TimeInterval(
        sbStart.add({ hours: 24, },),
        sbStart.add({ hours: 48, },),
      );
      const booking = new Booking(r1, t1, [iv1, iv2,],);
      assertEquals(booking.intervals.length, 2,);
    });
  });

  describe("sourceFileInfo", () => {
    it("é null por padrão", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      assertEquals(booking.sourceFileInfo, null,);
    });

    it("pode ser definido", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      booking.sourceFileInfo = new SourceFileInfo("test.tjp", 1, 0,);
      assertEquals(
        booking.sourceFileInfo,
        new SourceFileInfo("test.tjp", 1, 0,),
      );
    });
  });

  describe("overtime", () => {
    it("é 0 por padrão", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      assertEquals(booking.overtime, 0,);
    });

    it("pode ser definido", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      booking.overtime = 2 as Overtime;
      assertEquals(booking.overtime, 2,);
    });
  });

  describe("sloppy", () => {
    it("é 0 por padrão", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      assertEquals(booking.sloppy, 0,);
    });

    it("pode ser definido", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      booking.sloppy = 1 as Sloppy;
      assertEquals(booking.sloppy, 1,);
    });
  });

  describe("to_s", () => {
    it("retorna resource.fullId seguido dos intervals", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      const result = booking.to_s();
      assert(
        result.startsWith("r1 ",),
        `expected to start with "r1 ", got "${result}"`,
      );
    });

    it("formata múltiplos intervals com vírgula", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv1 = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const iv2 = new TimeInterval(
        sbStart.add({ hours: 24, },),
        sbStart.add({ hours: 48, },),
      );
      const booking = new Booking(r1, t1, [iv1, iv2,],);
      const result = booking.to_s();
      assert(
        result.includes(", ",),
        `expected ", " in result, got "${result}"`,
      );
    });
  });

  describe("to_tjp", () => {
    it("usa task.fullId quando taskMode é true", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      const result = booking.to_tjp(true,);
      assert(
        result.startsWith("t1 ",),
        `expected to start with "t1 ", got "${result}"`,
      );
    });

    it("usa resource.fullId quando taskMode é false", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      const result = booking.to_tjp(false,);
      assert(
        result.startsWith("r1 ",),
        `expected to start with "r1 ", got "${result}"`,
      );
    });

    it("formata o início no timezone explícito do projeto", () => {
      project.set("timezone", "America/Sao_Paulo",);
      const start = temporal.Instant.from("2024-01-01T00:30:00Z",);
      const iv = new TimeInterval(start, start.add({ hours: 24, },),);
      const booking = new Booking(r1, t1, [iv,],);
      assertEquals(
        booking.to_tjp(false,),
        "r1 2023-12-31 + 24h { overtime 2 }",
      );
    });

    it("inclui overtime no final", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const booking = new Booking(r1, t1, [iv,],);
      const result = booking.to_tjp(false,);
      assert(
        result.includes("{ overtime 2 }",),
        `expected "{ overtime 2 }" in result, got "${result}"`,
      );
    });

    it("separa múltiplos intervals com vírgula e nova linha", () => {
      const sbStart = temporal.Instant.from("2024-01-01T00:00:00Z",);
      const iv1 = new TimeInterval(
        sbStart,
        sbStart.add({ hours: 24, },),
      );
      const iv2 = new TimeInterval(
        sbStart.add({ hours: 24, },),
        sbStart.add({ hours: 48, },),
      );
      const booking = new Booking(r1, t1, [iv1, iv2,],);
      const result = booking.to_tjp(false,);
      assert(
        result.includes(",\n",),
        `expected ",\\n" in result, got "${result}"`,
      );
    });
  });
});
