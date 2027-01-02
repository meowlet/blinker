import { describe, expect, it } from "vitest";

import { scoreRun } from "@/game/sim/score";
import { LAWFUL, type Habits } from "@/game/sim/testing-pilot";

import { buildLevel } from "./build/build";
import { loadLevel } from "./index";
import { flown } from "./testing-flights";
import { testTownSource } from "./src/test-town";

const town = loadLevel("test-town");
const AVENUE = town.guide[1] ?? -1;

describe(
  "the queue at the light of the test town",
  { timeout: 240_000 },
  () => {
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
          const flight = flown(level, habits);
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
  },
);
