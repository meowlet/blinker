import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Command } from "./commands";
import type { Level } from "./level";
import type { RunState } from "./run-state";
import { drive, hold, startInLane, type ScriptEntry } from "./testing";
import { BRAKE_MAX, BRAKE_MIN, EMERGENCY_BRAKE } from "./tuning";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 }));

function after(ticks: number, script: ScriptEntry[]): RunState {
  return drive(level, script, ticks);
}

function posOf(state: RunState): number {
  return state.car.place.pos;
}

function stopping(
  speed: number,
  command: Command,
  on: Level = level,
): { ticks: number; distance: number } {
  let state = startInLane(on, { speed });
  const from = posOf(state);
  let ticks = 0;
  while (state.car.speed > 0) {
    state = drive(on, state.tick === 0 ? hold(command) : [], 1, state);
    ticks++;
  }
  return { ticks, distance: posOf(state) - from };
}

function stoppingTicks(speed: number, command: Command): number {
  return stopping(speed, command).ticks;
}

function stoppingDistance(o: { grip: number }): number {
  return stopping(kmh(50), "brake", { ...level, grip: o.grip }).distance;
}

describe("throttle", () => {
  it("adds ACCEL every tick", () => {
    expect(after(60, hold("throttle")).car.speed).toBe(12_000);
  });

  it("reaches 50 km/h from rest in 250 ticks", () => {
    expect(after(249, hold("throttle")).car.speed).toBe(49_800);
    expect(after(250, hold("throttle")).car.speed).toBe(kmh(50));
  });

  it("stops rising at the top speed", () => {
    expect(after(2000, hold("throttle")).car.speed).toBe(kmh(90));
  });

  it("moves the car by its new speed each tick", () => {
    const start = startInLane(level);
    expect(posOf(drive(level, hold("throttle"), 1)) - posOf(start)).toBe(200);
    expect(posOf(drive(level, hold("throttle"), 3)) - posOf(start)).toBe(1200);
  });

  it("covers 50 km/h worth of road in a second", () => {
    const from = startInLane(level, { speed: kmh(50) });
    expect(posOf(drive(level, [], 60, from)) - posOf(from)).toBe(3_000_000);
  });
});

describe("throttle on a slippery road", () => {
  it("is as strong as on a dry one", () => {
    const wet = { ...level, grip: 700 };
    expect(drive(wet, hold("throttle"), 60).car.speed).toBe(12_000);
  });
});

describe("coasting", () => {
  it("settles on the nearest 10 km/h when close to it", () => {
    const cruise = drive(
      level,
      [
        [0, "throttle", "press"],
        [240, "throttle", "release"],
      ],
      500,
    );
    expect(cruise.car.speed).toBe(kmh(50));
  });

  it("keeps a speed that is far from every 10 km/h", () => {
    const noSnap = drive(
      level,
      [
        [0, "throttle", "press"],
        [228, "throttle", "release"],
      ],
      500,
    );
    expect(noSnap.car.speed).toBe(45_600);
  });

  it("settles down as well as up, at exactly the snap distance", () => {
    const down = startInLane(level, { speed: 52_500 });
    expect(drive(level, [], 1, down).car.speed).toBe(kmh(50));
    const up = startInLane(level, { speed: 47_500 });
    expect(drive(level, [], 1, up).car.speed).toBe(kmh(50));
    const outside = startInLane(level, { speed: 52_501 });
    expect(drive(level, [], 1, outside).car.speed).toBe(52_501);
  });

  it("stops below 5 km/h", () => {
    const state = drive(
      level,
      [
        [0, "throttle", "press"],
        [18, "throttle", "release"],
      ],
      40,
    );
    expect(state.car.speed).toBe(0);
  });

  it("keeps rolling at exactly 5 km/h", () => {
    const from = startInLane(level, { speed: kmh(5) });
    expect(drive(level, [], 1, from).car.speed).toBe(kmh(5));
    const below = startInLane(level, { speed: kmh(5) - 1 });
    expect(drive(level, [], 1, below).car.speed).toBe(0);
  });
});

describe("braking", () => {
  it("starts gently and reaches full strength after 40 ticks", () => {
    const from = startInLane(level, { speed: kmh(90) });
    const first = drive(level, hold("brake"), 1, from);
    expect(first.car.speed).toBe(kmh(90) - BRAKE_MIN);
    expect(first.car.brakeTicks).toBe(1);
    const almost = drive(level, hold("brake"), 39, from);
    const ramped = drive(level, hold("brake"), 40, from);
    const later = drive(level, hold("brake"), 41, from);
    expect(almost.car.speed - ramped.car.speed).toBe(355);
    expect(ramped.car.speed - later.car.speed).toBe(BRAKE_MAX);
    expect(
      later.car.speed - drive(level, hold("brake"), 42, from).car.speed,
    ).toBe(BRAKE_MAX);
  });

  it("strengthens by 4.5 a tick, to 270 after 20 ticks", () => {
    const from = startInLane(level, { speed: kmh(90) });
    const half = drive(level, hold("brake"), 20, from);
    expect(half.car.speed).toBe(kmh(90) - 4_450);
    expect(drive(level, hold("brake"), 21, from).car.speed).toBe(
      half.car.speed - 270,
    );
  });

  it("stops from 40, 50 and 60 km/h in 11.96, 18.20 and 25.72 m", () => {
    expect(stopping(kmh(40), "brake")).toEqual({
      ticks: 122,
      distance: 2_582_370,
    });
    expect(stopping(kmh(50), "brake")).toEqual({
      ticks: 150,
      distance: 3_930_130,
    });
    expect(stopping(kmh(60), "brake")).toEqual({
      ticks: 177,
      distance: 5_555_670,
    });
    expect(stopping(kmh(50), "brake").distance).toBeLessThan(metres(18.5));
  });

  it("forgets the ramp when the brake is released", () => {
    const from = startInLane(level, { speed: kmh(90) });
    const released = drive(
      level,
      [
        [0, "brake", "press"],
        [30, "brake", "release"],
      ],
      31,
      from,
    );
    expect(released.car.brakeTicks).toBe(0);
  });

  it("wins over the throttle", () => {
    const from = startInLane(level, { speed: kmh(50) });
    const both = drive(
      level,
      [
        [0, "throttle", "press"],
        [0, "brake", "press"],
      ],
      1,
      from,
    );
    expect(both.car.speed).toBe(kmh(50) - BRAKE_MIN);
  });

  it("is weaker than the emergency brake, which wins over it", () => {
    const from = startInLane(level, { speed: kmh(50) });
    const both = drive(
      level,
      [
        [0, "brake", "press"],
        [0, "emergencyBrake", "press"],
      ],
      1,
      from,
    );
    expect(both.car.speed).toBe(kmh(50) - EMERGENCY_BRAKE);
    expect(stoppingTicks(kmh(50), "brake")).toBeGreaterThan(
      stoppingTicks(kmh(50), "emergencyBrake"),
    );
  });

  it("never drives the speed below zero", () => {
    const from = startInLane(level, { speed: 100 });
    expect(drive(level, hold("emergencyBrake"), 1, from).car.speed).toBe(0);
    expect(drive(level, hold("brake"), 5, from).car.speed).toBe(0);
  });

  it("takes longer on a slippery road", () => {
    expect(stoppingDistance({ grip: 700 })).toBeGreaterThan(
      stoppingDistance({ grip: 1000 }),
    );
    const wet = { ...level, grip: 700 };
    const from = startInLane(wet, { speed: kmh(50) });
    expect(drive(wet, hold("emergencyBrake"), 1, from).car.speed).toBe(
      kmh(50) - 378,
    );
  });
});
