import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { junctionOf, type Junction, type LightPhase } from "./level";
import { lightAt } from "./lights";
import { stopDistance } from "./speed";
import { drive, nearEndOf } from "./testing";
import { YELLOW_REACTION_TICKS } from "./tuning";
import { kmh, seconds } from "./units";

const lit = buildLevel(crossroads({ lights: true }));
const SOUTH = 0;
const ONSET = seconds(8);

function withPhases(offset: number, phases: LightPhase[]): Junction {
  return { ...junctionOf(lit, 0), lights: { offset, phases } };
}

describe("lightAt with uneven phases", () => {
  const times = { green: 60, yellow: 30, red: 210 };
  const three = withPhases(0, [
    { segmentId: 0, offset: 0, ...times },
    { segmentId: 3, offset: 90, ...times },
    { segmentId: 5, offset: 180, ...times },
  ]);

  it("starts each green at the phase's own offset", () => {
    expect(lightAt(three, 3, 89)).toBe("red");
    expect(lightAt(three, 3, 90)).toBe("green");
    expect(lightAt(three, 3, 150)).toBe("yellow");
    expect(lightAt(three, 3, 180)).toBe("red");
    expect(lightAt(three, 5, 179)).toBe("red");
    expect(lightAt(three, 5, 180)).toBe("green");
    expect(lightAt(three, 5, 240)).toBe("yellow");
    expect(lightAt(three, 5, 270)).toBe("red");
    expect(lightAt(three, 5, 0)).toBe("red");
  });

  it("shows one group at a time and none in the last tenth of the cycle", () => {
    for (let tick = 0; tick < 300; tick++) {
      const open = [0, 3, 5].filter((id) => lightAt(three, id, tick) !== "red");
      expect(open).toHaveLength(tick < 270 ? 1 : 0);
    }
  });

  it("is null for a phase whose times are all zero", () => {
    const dead = withPhases(0, [
      { segmentId: 0, offset: 0, green: 0, yellow: 0, red: 0 },
    ]);
    expect(lightAt(dead, 0, 0)).toBeNull();
    expect(lightAt(dead, 0, 77)).toBeNull();
  });
});

describe("couldStopOnYellow on a slippery road", () => {
  it("uses the stopping distance at the level's grip", () => {
    const wet = { ...lit, grip: 500 };
    const dry = stopDistance(kmh(50), 1000);
    const threshold =
      stopDistance(kmh(50), 500) + kmh(50) * YELLOW_REACTION_TICKS;
    expect(stopDistance(kmh(50), 500)).toBeGreaterThan(dry + 1);
    const flagAt = (back: number) => {
      const state = nearEndOf(wet, SOUTH, { back, speed: kmh(50), exit: 2 });
      return drive(wet, [], 1, { ...state, tick: ONSET }).car.couldStopOnYellow;
    };
    expect(flagAt(threshold)).toBe(true);
    expect(flagAt(threshold - 1)).toBe(false);
  });
});
