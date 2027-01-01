import { describe, expect, it } from "vitest";

import { encodeReplay, runReplay } from "@/game/sim/replay";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly, type Flight } from "@/game/sim/testing-route";
import { seconds } from "@/game/sim/units";

import { loadLevel } from "./index";

const town = loadLevel("test-town");

const fast = (overKmh: number): Habits => ({ ...LAWFUL, overKmh });
const AGAINST: [string, Habits, string[]][] = [
  [
    "running the lights, speeding and never signalling",
    { lights: false, signals: false, overKmh: 20 },
    ["NO_SIGNAL", "RED_LIGHT", "SPEEDING"],
  ],
  ["never signalling", { ...LAWFUL, signals: false }, ["NO_SIGNAL"]],
  ["speeding by 10 km/h", fast(10), ["SPEEDING"]],
  ["speeding by 20 km/h", fast(20), ["SPEEDING"]],
  ["speeding by 30 km/h", fast(30), ["SPEEDING"]],
  ["speeding by 40 km/h", fast(40), ["SPEEDING"]],
  ["speeding by 50 km/h", fast(50), ["SPEEDING"]],
  [
    "running the lights and speeding by 30 km/h",
    { ...fast(30), lights: false },
    ["RED_LIGHT", "SPEEDING"],
  ],
];
const RUNNER: Habits = { ...LAWFUL, lights: false };
const SIGNAL_SLACK = 6;

function driven(habits: Habits): Flight {
  return fly(town, (state) => pilot(town, state, habits));
}

function codesIn({ log }: Flight): string[] {
  return [...new Set(log.map((line) => line.split(" ")[1] ?? ""))].sort();
}

describe("the test town driven by the rules", () => {
  const lawful = driven(LAWFUL);
  const result = scoreRun(town, lawful.end);

  it("ends with the delivery, on the kerb inside the goal", () => {
    expect(lawful.end.status).toBe("delivered");
    const { place } = lawful.end.car;
    expect(place).toMatchObject({ kind: "segment", id: town.goal.segmentId });
    expect(place.pos).toBeGreaterThanOrEqual(town.goal.from);
    expect(place.pos).toBeLessThanOrEqual(town.goal.to);
  });

  it("earns no penalty anywhere on the route", () => {
    expect(lawful.log).toEqual([]);
  });

  it("is in time for three stars", () => {
    expect(result.ticks).toBeLessThanOrEqual(town.parTicks);
    expect(result.stars).toBe(3);
    expect(result.totalMs).toBe(result.timeMs - result.bonusMs);
  });

  it("gives the same end when its inputs are replayed", () => {
    const replay = encodeReplay(town.id, lawful.events);
    expect(runReplay(town, replay)).toEqual(lawful.end);
  });

  it("beats running the lights even when the roads are empty", () => {
    const empty = { ...town, traffic: [] };
    const flown = (habits: Habits) =>
      fly(empty, (state) => pilot(empty, state, habits));
    const kept = flown(LAWFUL);
    const run = flown(RUNNER);
    expect(kept.log).toEqual([]);
    expect(codesIn(run)).toEqual(["RED_LIGHT"]);
    expect(run.end.tick).toBeLessThan(kept.end.tick);
    expect(scoreRun(empty, run.end).totalMs).toBeGreaterThan(
      scoreRun(empty, kept.end).totalMs,
    );
  });

  describe("on empty roads", () => {
    const empty = { ...town, traffic: [] };
    const flown = (habits: Habits) =>
      fly(empty, (state) => pilot(empty, state, habits));
    const kept = flown(LAWFUL);
    const total = (flight: Flight) => scoreRun(empty, flight.end).totalMs;

    it("delivers by the rules in 100 to 140 seconds with no penalty", () => {
      expect(kept.end.status).toBe("delivered");
      expect(kept.log).toEqual([]);
      expect(kept.end.tick).toBeGreaterThanOrEqual(seconds(100));
      expect(kept.end.tick).toBeLessThanOrEqual(seconds(140));
    });

    const alone: [string, Habits, string[]][] = [
      ...AGAINST,
      ["running the lights", RUNNER, ["RED_LIGHT"]],
    ];

    it.each(alone)("scores worse when %s", (_, habits) => {
      const reckless = flown(habits);
      expect(reckless.end.status).toBe("delivered");
      expect(reckless.log).not.toEqual([]);
      if (habits.signals) expect(reckless.end.tick).toBeLessThan(kept.end.tick);
      expect(total(reckless)).toBeGreaterThan(total(kept));
    });
  });

  describe("and against the rules", { timeout: 90_000 }, () => {
    it.each(AGAINST)("scores worse when %s", (_, habits, codes) => {
      const reckless = driven(habits);
      const score = scoreRun(town, reckless.end);
      expect(reckless.end.status).toBe("delivered");
      expect(codesIn(reckless)).toEqual(codes);
      if (habits.signals) expect(score.ticks).toBeLessThanOrEqual(result.ticks);
      else if (habits.lights)
        expect(Math.abs(score.ticks - result.ticks)).toBeLessThanOrEqual(
          SIGNAL_SLACK,
        );
      expect(score.totalMs).toBeGreaterThan(result.totalMs);
      expect(score.stars).toBeLessThan(result.stars);
    });
  });
});
