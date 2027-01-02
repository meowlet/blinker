import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import { loadLevel } from "./index";
import { flown } from "./testing-flights";
import { testTownSource } from "./src/test-town";
import { TOWN_FLOWS, townTraffic } from "./src/test-town-traffic";

const town = loadLevel("test-town");
const SHIFT_S = 6;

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
          const flight = flown(level, habits);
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
      const flight = flown(level, LAWFUL);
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
