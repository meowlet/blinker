import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { overlapping } from "./collision";
import { segmentOf } from "./level";
import { initialState, type Place, type RunState } from "./run-state";
import { drive, npcOf, withNpcs } from "./testing";
import { BRAKE_MAX } from "./tuning";
import { kmh, metres } from "./units";

const cross = buildLevel(crossroads());
const EAST_IN = 3;
const LINE = segmentOf(cross, EAST_IN).length;
const inTheWay: Place = {
  kind: "connector",
  junctionId: 0,
  id: 2,
  pos: metres(12),
};

function suddenlyBlocked(backM: number, speed = 50): RunState[] {
  const from = initialState(cross);
  const { level, state } = withNpcs(
    cross,
    { ...from, car: { ...from.car, place: inTheWay } },
    [
      {
        segmentId: EAST_IN,
        pos: LINE - metres(backM),
        kmh: speed,
        exits: [2],
      },
    ],
  );
  const states = [state];
  for (let n = 0; n < 300 && states.at(-1)?.status === "running"; n++)
    states.push(drive(level, [], 1, states.at(-1) ?? state));
  return states;
}

function hardestBrake(states: RunState[]): number {
  let hardest = 0;
  states.forEach((state, n) => {
    const before = states[n - 1]?.npcs[0];
    const now = state.npcs[0];
    if (before && now) hardest = Math.max(hardest, before.speed - now.speed);
  });
  return hardest;
}

describe("a vehicle whose junction is suddenly taken", () => {
  it.each([17, 20, 25, 40])(
    "stops at the line from %i m back, braking no harder than a full brake",
    (backM) => {
      const states = suddenlyBlocked(backM);
      expect(hardestBrake(states)).toBeLessThanOrEqual(BRAKE_MAX);
      const end = states.at(-1);
      expect(end?.status).toBe("running");
      expect(end && npcOf(end)).toMatchObject({
        speed: 0,
        place: { kind: "segment", id: EAST_IN, pos: LINE },
      });
    },
  );

  it.each([2, 8, 15])(
    "is committed from %i m back: it drives on without braking",
    (backM) => {
      const states = suddenlyBlocked(backM);
      expect(hardestBrake(states)).toBe(0);
      for (const state of states) expect(npcOf(state).speed).toBe(kmh(50));
      expect(states.at(-1)?.status).toBe("crashed");
    },
  );

  it("stops from close by when it is slow enough", () => {
    const states = suddenlyBlocked(3, 15);
    expect(hardestBrake(states)).toBeLessThanOrEqual(BRAKE_MAX);
    const end = states.at(-1);
    expect(end && npcOf(end)).toMatchObject({ speed: 0, place: { pos: LINE } });
  });
});

describe("two vehicles that reach an uncontrolled crossing together", () => {
  it.each([0, 1, 2, 3, 5, 8])(
    "do not both drive on when one is %i m further back",
    (extraM) => {
      const from = initialState(cross);
      const placed = withNpcs(cross, from, [
        { segmentId: 0, pos: LINE - metres(40), kmh: 50, exits: [2] },
        {
          segmentId: EAST_IN,
          pos: LINE - metres(40 + extraM),
          kmh: 50,
          exits: [2],
        },
      ]);
      let state = placed.state;
      let touched = false;
      let hardest = 0;
      for (let n = 0; n < 3000 && state.npcs.length > 0; n++) {
        const before = state.npcs;
        state = drive(placed.level, [], 1, state);
        const [one, two] = state.npcs;
        if (one && two && overlapping(placed.level, one, two)) touched = true;
        for (const npc of state.npcs) {
          const was = before.find((other) => other.spawn === npc.spawn);
          if (was) hardest = Math.max(hardest, was.speed - npc.speed);
        }
      }
      expect(touched).toBe(false);
      expect(hardest).toBeLessThanOrEqual(BRAKE_MAX);
      expect(state.npcs).toEqual([]);
    },
  );
});
