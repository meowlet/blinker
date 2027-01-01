import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { TurnHint } from "@/game/next-turn";
import type { Car, RunState } from "@/game/sim/run-state";
import type { RunResult } from "@/game/sim/score";
import { startInLane } from "@/game/sim/testing";
import { BRAKE_RAMP_TICKS, MAX_SPEED } from "@/game/sim/tuning";
import { kmh } from "@/game/sim/units";

import type { Cue, CueId } from "./cues";
import { bedLevels, endCues, turnCues } from "./sound-cues";

const level = buildLevel(straightRoad());
const base = startInLane(level, { speed: kmh(40) });

function heard(cues: Cue[]): CueId[] {
  return cues.map(({ id }) => id);
}

function later(from: RunState, car: Partial<Car>): RunState {
  return { ...from, tick: from.tick + 1, car: { ...from.car, ...car } };
}

function hint(patch: Partial<TurnHint> = {}): TurnHint {
  return {
    turn: "left",
    exit: null,
    ordinal: null,
    metres: 0,
    onRoute: true,
    press: null,
    rejoin: false,
    ...patch,
  };
}

function result(status: RunResult["status"], stars: RunResult["stars"] = 0) {
  return {
    status,
    stars,
    ticks: 0,
    timeMs: 0,
    penaltyMs: 0,
    bonusMs: 0,
    totalMs: 0,
  };
}

describe("turnCues", () => {
  it("the turn plate reaching Ngay dings once", () => {
    expect(heard(turnCues(hint({ metres: 20 }), hint()))).toEqual(["turnNow"]);
    expect(heard(turnCues(hint(), hint()))).toEqual([]);
    expect(heard(turnCues(hint({ metres: 30 }), hint({ metres: 20 })))).toEqual(
      [],
    );
    expect(heard(turnCues(hint(), null))).toEqual([]);
  });

  it("dings twice when the exit is not the chosen one", () => {
    const unset = hint({ onRoute: false, press: "left" });
    expect(heard(turnCues(hint({ metres: 20 }), unset))).toEqual(["turnUnset"]);
    expect(heard(turnCues(unset, unset))).toEqual([]);
    expect(
      heard(turnCues(null, hint({ turn: "straight", onRoute: false }))),
    ).toEqual(["turnUnset"]);
  });

  it("a straight turn on route is silent", () => {
    expect(
      heard(turnCues(hint({ metres: 20 }), hint({ turn: "straight" }))),
    ).toEqual([]);
  });
});

describe("endCues", () => {
  it("end cues", () => {
    expect(endCues(result("crashed"))).toEqual([{ id: "crash", delayMs: 0 }]);
    expect(endCues(result("timedOut"))).toEqual([
      { id: "runFailed", delayMs: 0 },
    ]);
    expect(endCues(result("voided"))).toEqual([
      { id: "runFailed", delayMs: 0 },
    ]);
    expect(endCues(result("delivered", 2))).toEqual([
      { id: "delivered", delayMs: 0 },
      { id: "star1", delayMs: 620 },
      { id: "star2", delayMs: 840 },
    ]);
    expect(heard(endCues(result("delivered", 3)))).toEqual([
      "delivered",
      "star1",
      "star2",
      "star3",
    ]);
    expect(endCues(result("delivered", 0))).toEqual([
      { id: "delivered", delayMs: 0 },
    ]);
    expect(endCues(result("running"))).toEqual([]);
  });
});

describe("bedLevels", () => {
  it("is silent at rest and after the run ended", () => {
    const still = later(base, { speed: 0, brakeTicks: 20 });
    expect(bedLevels(still)).toEqual({ road: 0, brake: 0 });
    expect(bedLevels({ ...base, status: "delivered" })).toEqual({
      road: 0,
      brake: 0,
    });
  });

  it("follows the speed and the brake ramp", () => {
    const half = later(base, { speed: MAX_SPEED / 2 });
    expect(bedLevels(half)).toEqual({ road: 0.5, brake: 0 });
    expect(kmh(45)).toBe(MAX_SPEED / 2);
    expect(bedLevels(later(half, { brakeTicks: 20 })).brake).toBe(0.5);
    expect(
      bedLevels(later(half, { brakeTicks: BRAKE_RAMP_TICKS + 30 })).brake,
    ).toBe(1);
  });

  it("the road level never passes one", () => {
    const fast = later(base, { speed: MAX_SPEED * 1.5 });
    expect(bedLevels(fast)).toEqual({ road: 1, brake: 0 });
    expect(bedLevels(later(base, { speed: MAX_SPEED })).road).toBe(1);
  });
});
