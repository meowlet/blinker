import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { codesOf, drive, startInLane, type ScriptEntry } from "./testing";
import { kmh, metres } from "./units";

const road = buildLevel(straightRoad({ limitKmh: 90 }));

describe("CARGO_EMERGENCY", () => {
  const moving = (speedKmh: number) =>
    startInLane(road, { speed: kmh(speedKmh), pos: metres(100) });
  const stop = (script: ScriptEntry[], speedKmh = 50, ticks = 200) =>
    drive(road, script, ticks, moving(speedKmh));

  it("is given once for an emergency stop, however long the key is held", () => {
    const state = stop([[0, "emergencyBrake", "press"]]);
    expect(state.car.speed).toBe(0);
    expect(state.penalties).toEqual([{ code: "CARGO_EMERGENCY", tick: 0 }]);
  });

  it("is not given for a stop on the brake pedal", () => {
    const state = stop([[0, "brake", "press"]]);
    expect(state.car.speed).toBe(0);
    expect(state.penalties).toEqual([]);
  });

  it("is not given when the key goes down on a car standing still", () => {
    const state = stop(
      [
        [0, "emergencyBrake", "press"],
        [5, "throttle", "press"],
      ],
      0,
    );
    expect(state.car.speed).toBe(0);
    expect(state.penalties).toEqual([]);
  });

  it("is given again for each new press on a moving car", () => {
    const state = stop([
      [0, "emergencyBrake", "press"],
      [3, "emergencyBrake", "release"],
      [10, "emergencyBrake", "press"],
      [11, "emergencyBrake", "press"],
    ]);
    expect(codesOf(state)).toEqual(["CARGO_EMERGENCY", "CARGO_EMERGENCY"]);
  });

  it("is given for a tap that goes down and up in one tick", () => {
    const state = stop(
      [
        [0, "emergencyBrake", "press"],
        [0, "emergencyBrake", "release"],
      ],
      50,
      5,
    );
    expect(codesOf(state)).toEqual(["CARGO_EMERGENCY"]);
    expect(state.car.speed).toBe(kmh(50));
  });
});
