import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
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

describe("the time the test town is given", () => {
  it("is the lawful run plus the longest round of a light plus 10 seconds, rounded up to 10", () => {
    const lawful = fly(town, (state) => pilot(town, state, LAWFUL));
    const cycles = town.junctions.flatMap(({ lights }) =>
      (lights?.phases ?? []).map((p) => p.green + p.yellow + p.red),
    );
    const needed = lawful.end.tick + Math.max(...cycles) + seconds(10);
    expect(town.parTicks).toBe(Math.ceil(needed / seconds(10)) * seconds(10));
    expect(lawful.end.tick).toBeGreaterThanOrEqual(seconds(120));
    expect(lawful.end.tick).toBeLessThanOrEqual(seconds(160));
  });
});

describe("the slow bus on the avenue of the test town", () => {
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
});

describe("the test town with every flow of traffic moved in time", () => {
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
    30_000,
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
    30_000,
  );
});
