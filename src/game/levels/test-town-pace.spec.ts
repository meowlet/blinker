import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { initialState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { LAWFUL, PASSING, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { kmh, seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { flown } from "./testing-flights";
import { BUS_KMH } from "./src/test-town-traffic";

const town = loadLevel("test-town");
const AVENUE = town.guide[1] ?? -1;

function along(level: Level, habits: Habits) {
  let left = -1;
  let changed = -1;
  const flight = fly(level, (state) => {
    const { place, laneChange } = state.car;
    const onAvenue = place.kind === "segment" && place.id === AVENUE;
    if (onAvenue && laneChange && changed < 0) changed = place.pos;
    if (!onAvenue && left < 0 && changed >= 0) left = state.tick;
    return pilot(level, state, habits);
  });
  return { flight, left, changed };
}

describe("the time the test town is given", { timeout: 60_000 }, () => {
  it("is the lawful run plus the longest round of a light plus 10 seconds, rounded up to 10", () => {
    const lawful = flown(town, LAWFUL);
    const cycles = town.junctions.flatMap(({ lights }) =>
      (lights?.phases ?? []).map((p) => p.green + p.yellow + p.red),
    );
    const needed = lawful.end.tick + Math.max(...cycles) + seconds(10);
    expect(town.parTicks).toBe(Math.ceil(needed / seconds(10)) * seconds(10));
    expect(lawful.end.tick).toBeGreaterThanOrEqual(seconds(120));
    expect(lawful.end.tick).toBeLessThanOrEqual(seconds(150));
  });

  it("is driven in 120 to 150 seconds without a penalty by the pilot that passes too", () => {
    const passing = flown(town, PASSING);
    expect(passing.end.status).toBe("delivered");
    expect(passing.log).toEqual([]);
    expect(passing.end.tick).toBeGreaterThanOrEqual(seconds(120));
    expect(passing.end.tick).toBeLessThanOrEqual(seconds(150));
  });

  it("grows by at least the time the car stands first, and by no more than 20 seconds on top", () => {
    const lawful = flown(town, LAWFUL);
    const costs = [5, 15, 20, 25, 30].map((idleS) => {
      const late = fly(town, (state) =>
        state.tick < seconds(idleS) ? [] : pilot(town, state, LAWFUL),
      );
      expect(late.log).toEqual([]);
      return { idleS, cost: late.end.tick - lawful.end.tick };
    });
    expect(costs[0]?.cost).toBeGreaterThanOrEqual(seconds(3));
    for (const { idleS, cost } of costs.slice(1)) {
      expect(cost).toBeGreaterThanOrEqual(seconds(idleS));
      expect(cost).toBeLessThanOrEqual(seconds(idleS + 20));
    }
    costs.slice(1).forEach(({ cost }, n) => {
      expect(cost).toBeGreaterThan((costs[n]?.cost ?? 0) - seconds(1));
    });
  });
});

describe(
  "the slow bus on the avenue of the test town",
  { timeout: 60_000 },
  () => {
    const passing = along(town, LAWFUL);
    const following = along(town, { ...LAWFUL, keepsLaneUntilM: 100 });
    const road = town.segments[AVENUE];

    it("drives in the right lane of a road with two lanes each way", () => {
      const bus = town.traffic.find((spawn) => spawn.mkmh === kmh(BUS_KMH));
      expect(road?.lanes).toBe(2);
      expect(bus).toMatchObject({ exits: [2, 2] });
    });

    it("is passed over the dashed line without a penalty", () => {
      const solid = Math.min(...(road?.solid ?? []).map((line) => line.from));
      expect(passing.flight.log).toEqual([]);
      expect(passing.changed).toBeGreaterThan(0);
      expect(passing.changed).toBeLessThan(solid);
    });

    it("costs the car that stays behind it more than a second on the avenue", () => {
      expect(following.flight.end.status).toBe("delivered");
      expect(following.changed).toBeGreaterThan(passing.changed);
      expect(following.left - passing.left).toBeGreaterThan(seconds(1));
    });

    it("brings the car that passes it and the lorries to the goal at least 3 seconds sooner", () => {
      expect(following.flight.log).toEqual([]);
      expect(
        following.flight.end.tick - passing.flight.end.tick,
      ).toBeGreaterThanOrEqual(seconds(3));
    });
  },
);

describe("the traffic of the test town with the car left on its kerb", () => {
  it("takes less than 1 ms a step on average over twice the par time", () => {
    const end = 2 * town.parTicks;
    const rounds = [0, 1].map(() => {
      let now = initialState(town);
      const from = performance.now();
      while (now.tick < end) now = step(town, now, []);
      return (performance.now() - from) / end;
    });
    expect(Math.min(...rounds)).toBeLessThan(1);
  }, 60_000);
});
