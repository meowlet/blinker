import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  crossroads,
  straightRoad,
  teeJunction,
} from "@/game/levels/src/fixtures";

import type { Command } from "./commands";
import type { Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { drive, nearEndOf, type ScriptEntry } from "./testing";
import { kmh } from "./units";

const cross = buildLevel(crossroads());
const tee = buildLevel(teeJunction());
const road = buildLevel(straightRoad());

function tap(command: Command, times = 1): ScriptEntry[] {
  return Array.from({ length: times }).flatMap((_, n): ScriptEntry[] => [
    [n, command, "press"],
    [n, command, "release"],
  ]);
}

function press(level: Level, command: Command, times = 1): RunState {
  return drive(level, tap(command, times), times, initialState(level));
}

describe("the exit a car is heading for", () => {
  it("starts as the way straight on, or none where there is none", () => {
    expect(initialState(cross).car.exit).toBe(2);
    expect(initialState(tee).car.exit).toBeNull();
    expect(initialState(road).car.exit).toBeNull();
  });

  it("moves one place at a press and stops at either end of the list", () => {
    expect(press(cross, "exitLeft").car.exit).toBe(1);
    expect(press(cross, "exitLeft", 5).car.exit).toBe(0);
    expect(press(cross, "exitRight").car.exit).toBe(3);
    expect(press(cross, "exitRight", 5).car.exit).toBe(3);
  });

  it("stays where it is without a press", () => {
    expect(drive(cross, [], 5, initialState(cross)).car.exit).toBe(2);
    const released: ScriptEntry[] = [[0, "exitLeft", "release"]];
    expect(drive(cross, released, 5, initialState(cross)).car.exit).toBe(2);
  });

  it("moves once for a key that is held", () => {
    const held: ScriptEntry[] = [
      [0, "exitLeft", "press"],
      [1, "exitLeft", "press"],
    ];
    expect(drive(cross, held, 10, initialState(cross)).car.exit).toBe(1);
  });

  it("goes from none to the leftmost exit that is not a U-turn, or the rightmost", () => {
    expect(press(tee, "exitLeft").car.exit).toBe(1);
    expect(press(tee, "exitRight").car.exit).toBe(2);
    expect(press(tee, "exitLeft", 2).car.exit).toBe(0);
  });

  it("goes from none to a lone U-turn from either side", () => {
    expect(press(road, "exitLeft").car.exit).toBe(0);
    expect(press(road, "exitRight").car.exit).toBe(0);
  });

  it("does not change on a connector", () => {
    const from = nearEndOf(cross, 0, { speed: kmh(20), exit: 2 });
    const crossing = drive(cross, [], 1, from);
    expect(crossing.car.place.kind).toBe("connector");
    const pressed = drive(cross, [[1, "exitLeft", "press"]], 1, crossing);
    expect(pressed.car.exit).toBe(2);
  });

  it("is set again for the segment the car arrives on", () => {
    const from = nearEndOf(cross, 0, { speed: kmh(20), exit: 3 });
    const arrived = drive(cross, [], 600, from);
    expect(arrived.car.place).toMatchObject({ kind: "segment", id: 6 });
    expect(arrived.car.exit).toBeNull();
    const back = nearEndOf(cross, 3, { speed: kmh(20), exit: 0 });
    const turned = drive(cross, [], 300, back);
    expect(turned.car.place).toMatchObject({ kind: "segment", id: 2 });
    expect(turned.car.exit).toBeNull();
    const over = nearEndOf(tee, 3, { speed: kmh(20), exit: 2 });
    const landed = drive(tee, [], 600, over);
    expect(landed.car.place).toMatchObject({ kind: "segment", id: 1 });
    expect(landed.car.exit).toBeNull();
  });
});
