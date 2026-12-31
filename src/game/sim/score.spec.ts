import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { initialState, type RunState } from "./run-state";
import { scoreRun } from "./score";
import type { BonusCode, PenaltyCode } from "./tuning";

const level = buildLevel(straightRoad());

function ended(
  status: RunState["status"],
  o: { ticks?: number; penalties?: PenaltyCode[]; bonuses?: BonusCode[] } = {},
): RunState {
  return {
    ...initialState(level),
    status,
    tick: o.ticks ?? 600,
    penalties: (o.penalties ?? []).map((code, n) => ({ code, tick: n })),
    bonuses: (o.bonuses ?? []).map((code, n) => ({ code, tick: n })),
  };
}

function delivered(o: Parameters<typeof ended>[1] = {}): RunState {
  return ended("delivered", o);
}

describe("scoreRun", () => {
  it("adds the seconds of every penalty to the run time", () => {
    const result = scoreRun(
      level,
      delivered({ ticks: 600, penalties: ["RED_LIGHT"] }),
    );
    expect(result).toEqual({
      status: "delivered",
      ticks: 600,
      timeMs: 10_000,
      penaltyMs: 30_000,
      bonusMs: 0,
      totalMs: 40_000,
      stars: 2,
    });
  });

  it("counts the same penalty each time it was given", () => {
    const result = scoreRun(
      level,
      delivered({ penalties: ["SPEEDING", "SPEEDING", "NO_SIGNAL"] }),
    );
    expect(result.penaltyMs).toBe(13_000);
    expect(result.totalMs).toBe(23_000);
  });

  it("takes the seconds of every bonus off the total", () => {
    const result = scoreRun(
      level,
      delivered({
        penalties: ["SPEEDING"],
        bonuses: ["ROUNDABOUT_SIGNAL", "ROUNDABOUT_SIGNAL"],
      }),
    );
    expect(result.bonusMs).toBe(4_000);
    expect(result.totalMs).toBe(10_000 + 5_000 - 4_000);
  });

  it("rounds the run time to the nearest millisecond", () => {
    expect(scoreRun(level, delivered({ ticks: 601 })).timeMs).toBe(10_017);
    expect(scoreRun(level, delivered({ ticks: 1 })).timeMs).toBe(17);
    expect(scoreRun(level, delivered({ ticks: 0 })).timeMs).toBe(0);
  });

  it("gives no star to a run that did not deliver", () => {
    expect(scoreRun(level, ended("crashed")).stars).toBe(0);
    expect(scoreRun(level, ended("voided")).stars).toBe(0);
    expect(scoreRun(level, ended("timedOut")).stars).toBe(0);
    expect(scoreRun(level, ended("running")).stars).toBe(0);
  });

  it("gives one star for a delivery slower than par", () => {
    const late = delivered({ ticks: level.parTicks + 1 });
    expect(scoreRun(level, late).stars).toBe(1);
    expect(
      scoreRun(level, { ...late, penalties: [{ code: "SPEEDING", tick: 3 }] })
        .stars,
    ).toBe(1);
  });

  it("gives two stars for a delivery within par with a penalty", () => {
    const state = delivered({ ticks: level.parTicks, penalties: ["SPEEDING"] });
    expect(scoreRun(level, state).stars).toBe(2);
  });

  it("gives three stars for a clean delivery within par", () => {
    expect(scoreRun(level, delivered({ ticks: level.parTicks })).stars).toBe(3);
  });

  it("reports the status and ticks of a run that crashed", () => {
    const result = scoreRun(level, ended("crashed", { ticks: 120 }));
    expect(result).toMatchObject({
      status: "crashed",
      ticks: 120,
      timeMs: 2_000,
      totalMs: 2_000,
    });
  });
});
