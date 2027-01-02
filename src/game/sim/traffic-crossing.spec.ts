import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { overlapping } from "./collision";
import { crossingPhase } from "./crossings";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { npcOf, withNpcs, type NpcSeed } from "./testing";
import { BRAKE_MAX, CAR_LENGTH } from "./tuning";
import { kmh, metres, seconds } from "./units";

const PERIOD = seconds(20);
const WAIT = seconds(3);
const CROSS = seconds(6);
const FROM = metres(300);
const TO = metres(304);
const SPEED = kmh(40);

const road = buildLevel({
  ...straightRoad(),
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
const [crossing] = road.crossings;
if (!crossing) throw new Error("no crossing");

type Run = {
  states: RunState[];
  hardest: number;
  entered: number[];
  overlaps: number;
};

function run(seeds: NpcSeed[], tick: number, ticks: number): Run {
  const start = withNpcs(road, { ...initialState(road), tick }, seeds);
  const states = [start.state];
  const entered: number[] = [];
  let hardest = 0;
  let overlaps = 0;
  for (let n = 0; n < ticks; n++) {
    const before = states[n] ?? start.state;
    const after = step(start.level, before, []);
    states.push(after);
    for (const npc of after.npcs) {
      const was = before.npcs.find((other) => other.spawn === npc.spawn);
      if (!was) continue;
      hardest = Math.max(hardest, was.speed - npc.speed);
      if (was.place.pos <= FROM && npc.place.pos > FROM)
        entered.push(before.tick);
    }
    after.npcs.forEach((npc, index) => {
      for (const other of after.npcs.slice(index + 1))
        if (overlapping(start.level, npc, other)) overlaps += 1;
    });
  }
  return { states, hardest, entered, overlaps };
}

function vehicle(backM: number): NpcSeed {
  return { segmentId: 0, pos: FROM - metres(backM), kmh: 40 };
}

function at(states: RunState[], tick: number, from: number): RunState {
  const state = states[tick - from];
  if (!state) throw new Error(`no state at ${tick}`);
  return state;
}

describe("a vehicle that comes to a pedestrian crossing", () => {
  it("drives through at its speed while the crossing is clear", () => {
    const { states, hardest } = run([vehicle(60)], WAIT + CROSS, seconds(8));
    expect(hardest).toBe(0);
    const end = npcOf(at(states, WAIT + CROSS + seconds(8), WAIT + CROSS));
    expect(end.place.pos).toBeGreaterThan(TO + CAR_LENGTH);
  });

  it("stops at the edge while pedestrians wait and cross, and drives on when they are gone", () => {
    const { states, hardest, entered } = run([vehicle(60)], 0, PERIOD);
    const stopped = npcOf(at(states, WAIT + CROSS, 0));
    expect(stopped.speed).toBe(0);
    expect(stopped.place.pos).toBeLessThanOrEqual(FROM);
    expect(stopped.place.pos).toBeGreaterThan(FROM - metres(1));
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
    expect(entered).toHaveLength(1);
    expect(entered[0]).toBeGreaterThanOrEqual(WAIT + CROSS);
    expect(npcOf(at(states, PERIOD, 0)).place.pos).toBeGreaterThan(
      TO + CAR_LENGTH,
    );
  });

  it("drives on without braking when the pedestrians appear too late for a full brake", () => {
    const { states, hardest, entered } = run([vehicle(5)], 0, WAIT);
    expect(hardest).toBe(0);
    expect(entered).toHaveLength(1);
    expect(npcOf(at(states, WAIT, 0)).place.pos).toBeGreaterThan(TO);
  });

  it("never brakes harder than a full brake and never drives in among pedestrians, wherever it is when they appear", () => {
    for (let backM = 1; backM <= 80; backM += 1) {
      const { hardest, entered } = run([vehicle(backM)], PERIOD - 1, PERIOD);
      expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
      expect(entered).toHaveLength(1);
      expect(crossingPhase(crossing, entered[0] ?? 0)).not.toBe("crossing");
    }
  });

  it("is not stopped by a crossing its front has already entered", () => {
    const { hardest } = run([vehicle(-1)], WAIT, seconds(2));
    expect(hardest).toBe(0);
  });
});

describe("a queue of vehicles at a pedestrian crossing", () => {
  const seeds = [20, 35, 50, 65, 80, 95].map(vehicle);
  const { states, hardest, entered, overlaps } = run(seeds, 0, 2 * PERIOD);

  it("never overlaps and never brakes harder than a full brake", () => {
    expect(overlaps).toBe(0);
    expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it("gets every vehicle across within two periods, none among pedestrians", () => {
    expect(entered).toHaveLength(seeds.length);
    for (const tick of entered)
      expect(crossingPhase(crossing, tick)).not.toBe("crossing");
    const end = at(states, 2 * PERIOD, 0);
    for (const npc of end.npcs)
      expect(npc.place.pos).toBeGreaterThan(TO + CAR_LENGTH);
  });

  it("is back at its speed behind the crossing", () => {
    const end = at(states, 2 * PERIOD, 0);
    expect(end.npcs.every((npc) => npc.speed > SPEED - kmh(1))).toBe(true);
  });
});
