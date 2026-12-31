import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { RunState } from "./run-state";
import { step } from "./step";
import { drive, hold, startInLane } from "./testing";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 }));
const short = buildLevel(straightRoad({ lengthM: 400, limitKmh: 90 }));

function posOf(state: RunState): number {
  return state.car.place.pos;
}

function lengthOf(of: Level): number {
  const segment = of.segments[of.start.segmentId];
  if (!segment) throw new Error("the level has no start segment");
  return segment.length;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe("the end of the road", () => {
  it("is never passed, even at full throttle", () => {
    const length = lengthOf(short);
    let state = startInLane(short);
    let furthest = 0;
    for (let n = 0; n < 3000; n++) {
      state = drive(short, n === 0 ? hold("throttle") : [], 1, state);
      furthest = Math.max(furthest, posOf(state));
    }
    expect(furthest).toBe(length);
    expect(state.car.speed).toBe(0);
  });

  it("is never passed by a car that arrives too fast to stop", () => {
    const length = lengthOf(short);
    const from = startInLane(short, {
      speed: kmh(90),
      pos: length - metres(3),
    });
    const next = drive(short, hold("throttle"), 1, from);
    expect(posOf(next)).toBeLessThanOrEqual(length);
    expect(posOf(drive(short, hold("throttle"), 200, from))).toBe(length);
  });

  it("stops a coasting car before it", () => {
    const length = lengthOf(short);
    const from = startInLane(short, { speed: kmh(50) });
    const state = drive(short, [], 3000, from);
    expect(state.car.speed).toBe(0);
    expect(posOf(state)).toBeLessThanOrEqual(length);
    expect(length - posOf(state)).toBeLessThan(metres(1));
  });

  it("is never passed on a slippery road, where the car slows earlier", () => {
    const wet = { ...short, grip: 700 };
    const length = lengthOf(wet);
    const room = metres(20);
    const from = startInLane(wet, { speed: kmh(90), pos: length - room });
    expect(drive(wet, [], 1, from).car.speed).toBe(
      Math.floor(Math.sqrt(2 * 168 * room)),
    );
    expect(drive(short, [], 1, from).car.speed).toBe(
      Math.floor(Math.sqrt(2 * 240 * room)),
    );
    let state = startInLane(wet);
    let furthest = 0;
    for (let n = 0; n < 3000; n++) {
      state = drive(wet, n === 0 ? hold("throttle") : [], 1, state);
      furthest = Math.max(furthest, posOf(state));
    }
    expect(furthest).toBe(length);
    expect(state.car.speed).toBe(0);
  });

  it("does not slow a car that still has room to stop", () => {
    const from = startInLane(short, { speed: kmh(50) });
    expect(drive(short, [], 60, from).car.speed).toBe(kmh(50));
  });
});

describe("step", () => {
  it("advances the tick by one", () => {
    expect(drive(level, [], 7).tick).toBe(7);
  });

  it("returns a new state and leaves its arguments alone", () => {
    const frozenLevel = deepFreeze(structuredClone(level));
    const state = deepFreeze(startInLane(level, { speed: kmh(30) }));
    const events = deepFreeze([
      { tick: 0, command: "throttle" as const, kind: "press" as const },
    ]);
    const next = step(frozenLevel, state, events);
    expect(next).not.toBe(state);
    expect(next.car).not.toBe(state.car);
    expect(next.held).toEqual(["throttle"]);
    expect(state.held).toEqual([]);
    expect(state.tick).toBe(0);
  });

  it("keeps held commands in the order of COMMANDS, whatever the press order", () => {
    const state = drive(
      level,
      [
        [0, "signalLeft", "press"],
        [0, "brake", "press"],
        [1, "throttle", "press"],
      ],
      2,
    );
    expect(state.held).toEqual(["throttle", "brake", "signalLeft"]);
  });
});
