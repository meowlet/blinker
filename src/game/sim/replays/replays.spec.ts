import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";

import { SIM_VERSION } from "../commands";
import { runReplay } from "../replay";
import { scoreRun } from "../score";

import { SAMPLES, type Sample } from "./index";
import { RED_MARGIN_TICKS, ticksBeforeGreen } from "./red-margin";
import { outcomeOf } from "./trace";

const town = loadLevel("test-town");

function sample(name: string): Sample {
  const found = SAMPLES.find((entry) => entry.name === name);
  if (!found) throw new Error(`no sample ${name}`);
  return found;
}

function codesOf(penalties: { code: string }[]): string[] {
  return [...new Set(penalties.map(({ code }) => code))].sort();
}

describe("the stored sample replays", { timeout: 60_000 }, () => {
  const clean = sample("test-town-clean");
  const reckless = sample("test-town-reckless");
  const end = runReplay(town, clean.replay);
  const wild = runReplay(town, reckless.replay);
  const ran = runReplay(town, sample("test-town-red").replay);

  it.each(SAMPLES)("$name was recorded with this sim version", ({ replay }) => {
    expect(replay.simVersion).toBe(SIM_VERSION);
    expect(replay.levelId).toBe(town.id);
  });

  it.each(SAMPLES)(
    "$name gives the stored end, trace of every tick and score: a change here is a change of SIM_VERSION",
    ({ replay, expected }) => {
      expect(outcomeOf(town, replay)).toBe(expected);
    },
  );

  it.each(SAMPLES)(
    "$name stores an end, a trace and a score",
    ({ expected }) => {
      const stored: unknown = JSON.parse(expected);
      expect(stored).toEqual({
        end: expect.objectContaining({ status: "delivered" }),
        trace: expect.any(Number),
        score: expect.objectContaining({ status: "delivered" }),
      });
    },
  );

  it("has a clean run that delivers with no penalty and three stars", () => {
    expect(end.status).toBe("delivered");
    expect(end.penalties).toEqual([]);
    expect(scoreRun(town, end).stars).toBe(3);
  });

  it("has a reckless run that delivers after running a red light, speeding and never signalling", () => {
    expect(wild.status).toBe("delivered");
    expect(codesOf(wild.penalties)).toEqual([
      "NO_SIGNAL",
      "RED_LIGHT",
      "SPEEDING",
    ]);
  });

  it("scores the reckless run worse than the clean one although it is faster", () => {
    const lawful = scoreRun(town, end);
    const fast = scoreRun(town, wild);
    expect(fast.ticks).toBeLessThan(lawful.ticks);
    expect(fast.totalMs).toBeGreaterThan(lawful.totalMs);
    expect(fast.stars).toBeLessThan(lawful.stars);
  });

  it("has a run that keeps every rule but the red light, and scores worse than the clean one for it", () => {
    expect(ran.status).toBe("delivered");
    expect(codesOf(ran.penalties)).toEqual(["RED_LIGHT"]);
    expect(scoreRun(town, ran).ticks).toBeLessThan(scoreRun(town, end).ticks);
    expect(scoreRun(town, ran).totalMs).toBeGreaterThan(
      scoreRun(town, end).totalMs,
    );
  });

  it("runs its red light at least 1.5 seconds before it turns green", () => {
    const before = ticksBeforeGreen(town, ran) ?? -1;
    expect(
      before,
      `test-town-red crossed ${before} ticks before green: a small retiming of the town would lose its RED_LIGHT`,
    ).toBeGreaterThanOrEqual(RED_MARGIN_TICKS);
  });

  it("keeps the runs apart", () => {
    const ends = SAMPLES.map(({ expected }) => expected);
    expect(new Set(ends).size).toBe(SAMPLES.length);
  });
});
