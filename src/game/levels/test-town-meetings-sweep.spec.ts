import { beforeAll, describe, expect, it } from "vitest";

import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";
import {
  longestAlone,
  look,
  lorriesPassed,
  shiftedBy,
  type Seen,
} from "./testing-meetings";

const town = loadLevel("test-town");
const SHIFTS = Array.from({ length: 21 }, (_, n) => n - 10);

function meetingAt(by: number) {
  const level = shiftedBy(town, seconds(by));
  const seen: Seen[] = [];
  const flight = fly(level, (state) => {
    const now = look(level, state);
    if (now) seen.push(now);
    return pilot(level, state, LAWFUL);
  });
  return {
    by,
    fined: flight.log,
    status: flight.end.status,
    ticks: flight.end.tick,
    lorries: lorriesPassed(level, seen).length,
    alone: longestAlone(seen),
  };
}

type Met = ReturnType<typeof meetingAt>;

describe(
  "what a lawful run meets in the test town, with its traffic up to 10 seconds early or late",
  { timeout: 120_000 },
  () => {
    const met: Met[] = [];

    beforeAll(() => {
      for (const by of SHIFTS) met.push(meetingAt(by));
    }, 120_000);

    it("delivers without a penalty at every shift", () => {
      expect(met).toHaveLength(SHIFTS.length);
      expect(met.filter((run) => run.status !== "delivered")).toEqual([]);
      expect(met.flatMap((run) => run.fined)).toEqual([]);
    });

    it("passes a lorry in the right lane at every shift", () => {
      expect(met.filter((run) => run.lorries < 1).map((run) => run.by)).toEqual(
        [],
      );
    });

    it("is never without a vehicle to watch for longer than 24 seconds", () => {
      const longest = Math.max(...met.map((run) => run.alone));
      expect(longest).toBeLessThan(seconds(24));
    });

    it("takes between 120 and 140 seconds, and no shift changes that by more than 12", () => {
      const ticks = met.map((run) => run.ticks);
      expect(Math.min(...ticks)).toBeGreaterThanOrEqual(seconds(120));
      expect(Math.max(...ticks)).toBeLessThanOrEqual(seconds(140));
      expect(Math.max(...ticks) - Math.min(...ticks)).toBeLessThan(seconds(12));
    });
  },
);
