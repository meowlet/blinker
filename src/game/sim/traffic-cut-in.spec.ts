import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { RunState } from "./run-state";
import {
  drive,
  npcOf,
  startInLane,
  withNpcs,
  type ScriptEntry,
} from "./testing";
import { BRAKE_MAX, CAR_LENGTH } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 80 }));
const SIGNALLED = seconds(1);
const SCRIPT: ScriptEntry[] = [
  [0, "signalRight", "press"],
  [0, "signalRight", "release"],
  [SIGNALLED, "laneRight", "press"],
  [SIGNALLED, "laneRight", "release"],
];

function cutIn(behindKmh: number, ownKmh: number, gapM: number) {
  const from = metres(300);
  const tail = from + kmh(ownKmh) * SIGNALLED - CAR_LENGTH;
  const behind = tail - metres(gapM) - kmh(behindKmh) * SIGNALLED;
  const { level, state } = withNpcs(
    road,
    startInLane(road, { pos: from, lane: 0, speed: kmh(ownKmh) }),
    [{ segmentId: 0, lane: 1, pos: behind, kmh: behindKmh }],
  );
  let now: RunState = state;
  let hardest = 0;
  for (let n = 0; n < seconds(12) && now.status === "running"; n++) {
    const before = npcOf(now).speed;
    now = drive(level, SCRIPT, 1, now);
    hardest = Math.max(hardest, before - npcOf(now).speed);
  }
  return { now, hardest };
}

function smallestSafeGapM(behindKmh: number, ownKmh: number): number {
  for (let gap = 0; gap <= 60; gap += 0.5)
    if (cutIn(behindKmh, ownKmh, gap).now.status === "running") return gap;
  return Infinity;
}

describe("a car that changes into the lane of a faster vehicle behind it", () => {
  it("is hit when it pulls in 5 m ahead of one at 60 km/h while doing 30", () => {
    const { now, hardest } = cutIn(60, 30, 5);
    expect(now.status).toBe("crashed");
    expect(now.penalties).toEqual([]);
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it("is not hit with the 12 m a full brake can take up", () => {
    const { now, hardest } = cutIn(60, 30, 12);
    expect(now.status).toBe("running");
    expect(now.car.place).toMatchObject({ lane: 1 });
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
    expect(hardest).toBeGreaterThan(0);
  });

  it("is not hit 5 m ahead of one that drives no faster than itself", () => {
    const { now, hardest } = cutIn(60, 60, 5);
    expect(now.status).toBe("running");
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it.each([
    [40, 20, 3],
    [60, 30, 6],
    [80, 40, 10.5],
    [80, 60, 3],
  ])(
    "needs more room the faster the other closes in: %i km/h behind, %i km/h itself, %f m",
    (behindKmh, ownKmh, gapM) => {
      expect(smallestSafeGapM(behindKmh, ownKmh)).toBe(gapM);
    },
  );
});
