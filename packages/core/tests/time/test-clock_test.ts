import { describe, it, } from "@std/testing/bdd";
import { assertEquals, assertStrictEquals, } from "@std/assert";
import { temporal, } from "../../src/time/temporal.ts";
import { TestClock, } from "./test-clock.ts";

const FIXED_INSTANT = "2026-01-15T12:00:00Z";

describe("TestClock", () => {
  it("returns the same fixed instant without consulting the host clock", () => {
    const clock = new TestClock(FIXED_INSTANT,);

    assertEquals(clock.now().toString(), FIXED_INSTANT,);
    assertEquals(clock.now().toString(), FIXED_INSTANT,);
  });

  it("accepts an injected Instant", () => {
    const instant = temporal.Instant.from(FIXED_INSTANT,);
    const clock = new TestClock(instant,);

    assertStrictEquals(clock.now(), instant,);
  });

  it("advances by an exact Temporal duration", () => {
    const clock = new TestClock(FIXED_INSTANT,);

    const advanced = clock.advance(
      temporal.Duration.from({ hours: 2, minutes: 30, },),
    );

    assertEquals(advanced.toString(), "2026-01-15T14:30:00Z",);
    assertEquals(clock.now().toString(), "2026-01-15T14:30:00Z",);
  });

  it("resets to another explicit instant", () => {
    const clock = new TestClock(FIXED_INSTANT,);

    clock.set("2024-02-29T23:59:59Z",);

    assertEquals(clock.now().toString(), "2024-02-29T23:59:59Z",);
  });
});
