import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { watchCrossing } from "./crossings";
import type { RunState } from "./run-state";
import { stopDistance } from "./speed";
import { codesOf, drive, startInLane } from "./testing";
import { CROSSING_REACTION_TICKS, SPEEDING_MARGIN } from "./tuning";
import { kmh, metres } from "./units";

const FROM = metres(300);
const road = buildLevel({
  ...straightRoad({ limitKmh: 50 }),
  crossings: [
    {
      road: "main",
      atM: 300,
      widthM: 4,
      periodS: 20,
      offsetS: 0,
      waitS: 3,
      crossS: 6,
    },
  ],
});
const TOP = kmh(50) + SPEEDING_MARGIN;
const REACH = stopDistance(TOP, road.grip) + TOP * CROSSING_REACTION_TICKS;

function approach(back: number, speed: number): RunState {
  return startInLane(road, { lane: 0, speed, pos: FROM - back });
}

describe("a car that speeds towards a crossing where someone waits", () => {
  it("is judged as if it drove at the limit plus the margin", () => {
    const fast = approach(REACH, kmh(80));
    expect(watchCrossing(road, fast.car, 0).couldStopForCrossing).toBe(true);
    const nearer = approach(REACH - 1, kmh(80));
    expect(watchCrossing(road, nearer.car, 0).couldStopForCrossing).toBe(false);
  });

  it("is fined for driving on where a car at the limit could have stopped", () => {
    const end = drive(road, [], 150, approach(REACH, kmh(80)));
    expect(end.car.place.pos).toBeGreaterThan(FROM);
    expect(codesOf(end)).toContain("NO_YIELD");
  });

  it("keeps its own speed in the decision while it is within the margin", () => {
    const slow = kmh(30);
    const own = stopDistance(slow, road.grip) + slow * CROSSING_REACTION_TICKS;
    expect(
      watchCrossing(road, approach(own, slow).car, 0).couldStopForCrossing,
    ).toBe(true);
    expect(
      watchCrossing(road, approach(own - 1, slow).car, 0).couldStopForCrossing,
    ).toBe(false);
  });
});
