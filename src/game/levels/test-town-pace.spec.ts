import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { initialState } from "@/game/sim/run-state";
import { scoreRun } from "@/game/sim/score";
import { step } from "@/game/sim/step";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { kmh, seconds } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import { loadLevel } from "./index";
import { testTownSource } from "./src/test-town";
import { BUS_KMH, TOWN_FLOWS, townTraffic } from "./src/test-town-traffic";

const town = loadLevel("test-town");
const AVENUE = town.guide[1] ?? -1;
const SHIFT_S = 6;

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

function shifted(by: (index: number) => number): Level {
  const flows = TOWN_FLOWS.map((flow, index) => ({
    ...flow,
    fromS: flow.fromS + by(index),
  }));
  return buildLevel({ ...testTownSource, traffic: townTraffic(flows) });
}

function draws(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

describe("the time the test town is given", { timeout: 60_000 }, () => {
  it("is the lawful run plus the longest round of a light plus 10 seconds, rounded up to 10", () => {
    const lawful = fly(town, (state) => pilot(town, state, LAWFUL));
    const cycles = town.junctions.flatMap(({ lights }) =>
      (lights?.phases ?? []).map((p) => p.green + p.yellow + p.red),
    );
    const needed = lawful.end.tick + Math.max(...cycles) + seconds(10);
    expect(town.parTicks).toBe(Math.ceil(needed / seconds(10)) * seconds(10));
    expect(lawful.end.tick).toBeGreaterThanOrEqual(seconds(110));
    expect(lawful.end.tick).toBeLessThanOrEqual(seconds(150));
  });

  it("grows by at least the time the car stands first, and by no more than 20 seconds on top", () => {
    const lawful = fly(town, (state) => pilot(town, state, LAWFUL));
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

describe("the queue at the light of the test town", { timeout: 60_000 }, () => {
  it("is not worth passing in the lane that may not turn there, whenever the light comes round", () => {
    const beaten: string[] = [];
    for (let startS = 0; startS < 29; startS += 4) {
      const level = buildLevel({
        ...testTownSource,
        nodes: testTownSource.nodes.map((node) =>
          node.lightSeconds
            ? { ...node, lightSeconds: { ...node.lightSeconds, startS } }
            : node,
        ),
      });
      const total = (habits: Habits) => {
        const flight = fly(level, (state) => pilot(level, state, habits));
        return {
          ms: scoreRun(level, flight.end).totalMs,
          codes: flight.log.map((line) => line.split(" ")[1]),
        };
      };
      const kept = total(LAWFUL);
      const jump = total({ ...LAWFUL, jumpsQueueOn: { [AVENUE]: 1 } });
      expect(jump.codes).toContain("WRONG_LANE");
      if (jump.ms <= kept.ms) beaten.push(`light from ${startS} s`);
    }
    expect(beaten).toEqual([]);
  });
});

describe(
  "the time a lawful run of the test town takes",
  { timeout: 60_000 },
  () => {
    it("moves smoothly when the traffic comes up to 10 s sooner or later and the car drives up to 4 km/h slower", () => {
      const times: number[] = [];
      for (const underKmh of [0, 4])
        for (let by = -10; by <= 10; by += 4) {
          const level: Level = {
            ...town,
            traffic: town.traffic.map((spawn) =>
              spawn.tick === 0
                ? spawn
                : { ...spawn, tick: Math.max(1, spawn.tick + seconds(by)) },
            ),
          };
          const habits = { ...LAWFUL, overKmh: -underKmh };
          const flight = fly(level, (state) => pilot(level, state, habits));
          expect(flight.end.status).toBe("delivered");
          expect(flight.log).toEqual([]);
          times.push(flight.end.tick);
        }
      const mean = times.reduce((sum, time) => sum + time, 0) / times.length;
      const spread = Math.sqrt(
        times.reduce((sum, time) => sum + (time - mean) * (time - mean), 0) /
          times.length,
      );
      expect(spread).toBeLessThan(seconds(6));
      expect(Math.max(...times) - Math.min(...times)).toBeLessThan(seconds(24));
    });
  },
);

describe(
  "the test town with every flow of traffic moved in time",
  { timeout: 60_000 },
  () => {
    const judged = (level: Level) => {
      const flight = fly(level, (state) => pilot(level, state, LAWFUL));
      return {
        status: flight.end.status,
        log: flight.log,
        stars: scoreRun(level, flight.end).stars,
      };
    };
    const clean = { status: "delivered", log: [], stars: 3 };

    it.each([SHIFT_S, -SHIFT_S])(
      "is still driven by the rules for three stars when all come %i s later",
      (by) => {
        expect(judged(shifted(() => by))).toEqual(clean);
      },
      60_000,
    );

    it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
      "is still driven by the rules for three stars when each moves by up to 6 s its own way, draw %i",
      (seed) => {
        const next = draws(seed);
        const by = TOWN_FLOWS.map(
          () => Math.round(next() * 2 * SHIFT_S) - SHIFT_S,
        );
        expect(judged(shifted((index) => by[index] ?? 0))).toEqual(clean);
      },
      60_000,
    );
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
