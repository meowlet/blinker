import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { buildLevel } from "@/game/levels/build/build";
import type { Flow } from "@/game/levels/src/flows";
import { testTownSource } from "@/game/levels/src/test-town";
import { TOWN_FLOWS, townTraffic } from "@/game/levels/src/test-town-traffic";

import type { Level } from "./level";
import { initialState } from "./run-state";
import { step } from "./step";
import { differing, lookupsOf } from "./testing-lookups";
import { LAWFUL, pilot, type Habits } from "./testing-pilot";
import { seconds } from "./units";

const CRUISERS: Flow = {
  road: "east6",
  direction: "backward",
  lane: 1,
  atM: 5,
  kmh: 65,
  exits: [[0, 0, 1, 1, 2, 2]],
  everyS: 16,
  jitterS: 2,
  fromS: 15,
  untilS: 380,
  seed: 91,
};

function compared(
  level: Level,
  habits: Habits | null,
  from: number,
  until: number,
) {
  const wrong: string[] = [];
  const unlike: number[] = [];
  let lookups = 0;
  let state = initialState(level);
  while (state.status === "running" && state.tick < until) {
    const { tick } = state;
    const next = step(level, state, habits ? pilot(level, state, habits) : []);
    if (tick >= from) {
      const { looked, after } = lookupsOf(level, state, next.car);
      lookups += looked.length;
      if (JSON.stringify(after) !== JSON.stringify(next.npcs))
        unlike.push(tick);
      for (const { self, at, indexed, scanned } of differing(looked))
        wrong.push(
          `${tick}: ${self} at ${JSON.stringify(at)} ${indexed} not ${scanned}`,
        );
    }
    state = next;
  }
  return { wrong, unlike, lookups, end: state };
}

describe("the vehicle ahead, looked up among those at the junction ahead", () => {
  it(
    "is at the gap a scan of every vehicle gives, at every lookup of a lawful run of the test town",
    { timeout: 30_000 },
    () => {
      const town = loadLevel("test-town");
      const run = compared(town, LAWFUL, 0, town.parTicks * 4);
      expect(run.end.status).toBe("delivered");
      expect(run.unlike).toEqual([]);
      expect(run.lookups).toBeGreaterThan(300_000);
      expect(run.wrong).toEqual([]);
    },
  );

  it(
    "is at that gap through 30 s of the town with cruisers added",
    { timeout: 30_000 },
    () => {
      const level = buildLevel({
        ...testTownSource,
        traffic: townTraffic([...TOWN_FLOWS, CRUISERS]),
      });
      const run = compared(level, null, seconds(90), seconds(120));
      expect(run.unlike).toEqual([]);
      expect(run.lookups).toBeGreaterThan(50_000);
      expect(run.wrong).toEqual([]);
    },
  );
});
