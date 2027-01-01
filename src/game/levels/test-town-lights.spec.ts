import { describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { buildLevel } from "./build/build";
import { loadLevel } from "./index";
import { testTownSource } from "./src/test-town";

const town = loadLevel("test-town");
const RUNNER: Habits = { ...LAWFUL, lights: false };
const LIGHT_FINES = ["RED_LIGHT", "YELLOW_LIGHT"];
const STEP_S = 0.5;
const PARTS = [0, 1, 2, 3];
const CYCLE = Math.max(
  ...town.junctions.flatMap(({ lights }) =>
    (lights?.phases ?? []).map((p) => p.green + p.yellow + p.red),
  ),
);

function lightsFrom(startS: number): Level {
  return buildLevel({
    ...testTownSource,
    nodes: testTownSource.nodes.map((node) =>
      node.lightSeconds
        ? { ...node, lightSeconds: { ...node.lightSeconds, startS } }
        : node,
    ),
  });
}

function judged(level: Level, habits: Habits) {
  const flight = fly(level, (state) => pilot(level, state, habits));
  expect(flight.end.status).toBe("delivered");
  return {
    ticks: flight.end.tick,
    ms: scoreRun(level, flight.end).totalMs,
    codes: [...new Set(flight.log.map((line) => line.split(" ")[1] ?? ""))],
  };
}

describe(
  "the light of the test town, started at every half second of its round",
  { timeout: 240_000 },
  () => {
    const fined = { busy: 0, empty: 0 };
    const lawful: number[] = [];

    it.each(PARTS)(
      "never lets a driver gain by running it, and never fines one who keeps the rules: part %i",
      (part) => {
        const steps = Math.ceil(CYCLE / seconds(STEP_S));
        for (let n = part; n < steps; n += PARTS.length) {
          const busy = lightsFrom(n * STEP_S);
          const worlds = { busy, empty: { ...busy, traffic: [] } };
          for (const world of ["busy", "empty"] as const) {
            const kept = judged(worlds[world], LAWFUL);
            const run = judged(worlds[world], RUNNER);
            if (world === "busy") lawful.push(kept.ticks);
            expect(kept.codes).toEqual([]);
            expect(
              run.codes.filter((code) => !LIGHT_FINES.includes(code)),
            ).toEqual([]);
            if (run.codes.length === 0) continue;
            fined[world] += 1;
            expect(run.ms).toBeGreaterThan(kept.ms);
          }
        }
      },
    );

    it("changes the time of a driver who keeps the rules by less than 8 seconds", () => {
      expect(lawful).toHaveLength(Math.ceil(CYCLE / seconds(STEP_S)));
      expect(Math.max(...lawful) - Math.min(...lawful)).toBeLessThan(
        seconds(8),
      );
    });

    it("fines the runner at 10 or more of those starts with traffic and 12 or more without", () => {
      expect(fined.busy).toBeGreaterThanOrEqual(10);
      expect(fined.empty).toBeGreaterThanOrEqual(12);
    });
  },
);
