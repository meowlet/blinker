import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, teeJunction } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { drive, driveUntil, nearEndOf } from "./testing";
import { kmh, metres } from "./units";

const cross = buildLevel(crossroads());
const tee = buildLevel(teeJunction());
const SOUTH = 0;
const LENGTH = segmentOf(cross, SOUTH).length;

describe("the oncoming lane at the end of a segment", () => {
  it("voids the run of a car that crosses the line in it", () => {
    const from = nearEndOf(cross, SOUTH, { lane: -1, speed: kmh(30), exit: 2 });
    const state = drive(cross, [], 1, from);
    expect(state.status).toBe("voided");
    expect(state.car.place).toMatchObject({ kind: "segment", pos: LENGTH });
  });

  it("voids the run of a car with no exit too", () => {
    const from = nearEndOf(tee, 0, {
      lane: -1,
      back: metres(50),
      speed: kmh(30),
    });
    const state = driveUntil(tee, from, (s) => s.status !== "running");
    expect(state.status).toBe("voided");
  });

  it("voids the run of a car that settles in it mid-change at the line", () => {
    const from = nearEndOf(cross, SOUTH, {
      speed: kmh(30),
      exit: 2,
      laneChange: { to: -1, ticksLeft: 40, solidCrossed: true },
    });
    expect(drive(cross, [], 1, from).status).toBe("voided");
  });

  it("does not void a car that stands at the line while it changes out of it", () => {
    const from = nearEndOf(tee, 0, {
      lane: -1,
      back: 0,
      laneChange: { to: 0, ticksLeft: 60, solidCrossed: true },
    });
    const waiting = drive(tee, [], 1, from);
    expect(waiting.status).toBe("running");
    expect(waiting.car.laneChange).toMatchObject({ to: 0, ticksLeft: 59 });
    const done = drive(tee, [], 70, from);
    expect(done.status).toBe("running");
    expect(done.car.place).toMatchObject({ lane: 0 });
  });

  it("does not void a car in its own lane", () => {
    const from = nearEndOf(cross, SOUTH, { speed: kmh(30), exit: 2 });
    expect(drive(cross, [], 1, from).status).toBe("running");
    const before = nearEndOf(cross, SOUTH, {
      lane: -1,
      back: metres(50),
      speed: kmh(30),
      exit: 2,
    });
    expect(drive(cross, [], 1, before).status).toBe("running");
  });
});
