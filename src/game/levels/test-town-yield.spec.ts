import { beforeAll, describe, expect, it } from "vitest";

import { scoreRun } from "@/game/sim/score";
import { LAWFUL, type Habits } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import { codesIn, flown } from "./testing-flights";
import { shiftedBy } from "./testing-meetings";

const town = loadLevel("test-town");
const PUSHY: Habits = { ...LAWFUL, noYield: true };
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);
const UNFINED_GAIN_MS = 7_000;
const FINED_LOSS_MS = 20_000;

type Run = { by: number; status: string; codes: string[]; gainMs: number };

describe(
  "never giving way in the test town, with its traffic up to 10 seconds early or late",
  { timeout: 180_000 },
  () => {
    const runs: Run[] = [];
    const fined = () => runs.filter((run) => run.codes.length > 0);

    beforeAll(() => {
      for (const by of SHIFTS) {
        const level = shiftedBy(town, seconds(by));
        const pushy = flown(level, PUSHY);
        runs.push({
          by,
          status: pushy.end.status,
          codes: codesIn(pushy),
          gainMs:
            scoreRun(level, flown(level).end).totalMs -
            scoreRun(level, pushy.end).totalMs,
        });
      }
    }, 180_000);

    it("is never hit and is fined for nothing but NO_YIELD", () => {
      expect(runs).toHaveLength(SHIFTS.length);
      expect(runs.filter((run) => run.status !== "delivered")).toEqual([]);
      expect(new Set(runs.flatMap((run) => run.codes))).toEqual(
        new Set(["NO_YIELD"]),
      );
    });

    it("is fined at 4 or more of the 21 shifts, and each fine leaves it more than 20 seconds behind", () => {
      expect(fined().length).toBeGreaterThanOrEqual(4);
      expect(fined().filter((run) => run.gainMs > -FINED_LOSS_MS)).toEqual([]);
    });

    it("gains at most 7 seconds where the gap it takes is still a legal one", () => {
      expect(runs.filter((run) => run.gainMs > UNFINED_GAIN_MS)).toEqual([]);
    });
  },
);
