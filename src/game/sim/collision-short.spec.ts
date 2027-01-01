import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import type { RunState } from "./run-state";
import { codesOf, drive, nearEndOf, withNpcs } from "./testing";
import { kmh, metres } from "./units";

const town = buildLevel(roundabout());
const ENTRY = 0;
const RING = 8;
const OWN = 1;
const FROM_RING = 3;

function enterBehind(
  via: number,
  npcKmh: number,
  ticks: number,
  ownKmh = 8,
): RunState {
  const from = nearEndOf(town, ENTRY, {
    lane: 1,
    back: 1,
    speed: kmh(ownKmh),
    exit: 0,
    signal: "left",
    signalTicks: 100,
  });
  const { level, state } = withNpcs(town, from, [
    { segmentId: RING, lane: 1, pos: metres(0.87), kmh: npcKmh, via },
  ]);
  return drive(level, [], ticks, state);
}

describe("an entry connector shorter than a car", () => {
  it("is entered without a crash behind a ring vehicle that has just passed", () => {
    const entered = enterBehind(FROM_RING, 25, 1);
    expect(entered.car.place).toMatchObject({ kind: "connector", id: OWN });
    expect(entered.status).toBe("running");
    const later = enterBehind(FROM_RING, 25, 120);
    expect(later.status).toBe("running");
    expect(codesOf(later)).toEqual([]);
  });

  it("leaves a car that pushes in beside the passing vehicle to the shapes of the two paths", () => {
    const end = enterBehind(FROM_RING, 25, 120, 20);
    expect(end.status).toBe("crashed");
    expect(end.tick).toBeGreaterThan(1);
  });

  it("still holds the tail of a vehicle that came through it", () => {
    expect(enterBehind(OWN, 0, 1).status).toBe("crashed");
  });

  it("still ends in a crash when the car drives into a ring vehicle that stands there", () => {
    const end = enterBehind(FROM_RING, 0, 120);
    expect(end.status).toBe("crashed");
    expect(end.tick).toBeGreaterThan(1);
  });
});
