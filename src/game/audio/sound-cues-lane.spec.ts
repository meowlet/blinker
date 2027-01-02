import { describe, expect, it } from "vitest";

import { LANES_CLEAR, type LaneWarning } from "@/game/lane-clear";
import type { Car, RunState } from "@/game/sim/run-state";
import { drive, type ScriptEntry } from "@/game/sim/testing";
import { LANE_WISH_TICKS } from "@/game/sim/tuning";

import type { CueId } from "./cues";
import { tickCues } from "./sound-cues";
import { base, BUSY, level, rig } from "./testing-director";

const TICKS = 12;

function laneOnly(ids: CueId[]): CueId[] {
  return ids.filter((id) => id === "laneStart" || id === "laneBarred");
}

function tap(tick: number): ScriptEntry[] {
  return [
    [tick, "laneRight", "press"],
    [tick, "laneRight", "release"],
  ];
}

function heard(script: ScriptEntry[], laneBusy: LaneWarning) {
  const { director, played } = rig();
  const cues: CueId[] = [];
  let state = base;
  for (let n = 0; n < TICKS; n++) {
    const next = drive(level, script, 1, state);
    const views = [
      { state, laneBusy },
      { state: next, laneBusy },
    ] as const;
    cues.push(...tickCues(...views).map(({ id }) => id));
    director.tick(...views);
    director.frame(next);
    state = next;
  }
  return { cues: laneOnly(cues), played: laneOnly(played()), end: state };
}

function pair(before: Partial<Car>, after: Partial<Car>): CueId[] {
  const from: RunState = { ...base, car: { ...base.car, ...before } };
  const to: RunState = {
    ...base,
    tick: base.tick + 1,
    car: { ...base.car, ...after },
  };
  return tickCues(
    { state: from, laneBusy: BUSY },
    { state: to, laneBusy: BUSY },
  ).map(({ id }) => id);
}

describe("a lane key toward a barred arrow", () => {
  it("a tap inside one tick warns and does not swish", () => {
    const { cues, played, end } = heard(tap(2), BUSY);
    expect(end.held).toEqual([]);
    expect(end.car.laneChange?.to).toBe(2);
    expect(cues).toContain("laneBarred");
    expect(played).toEqual(["laneBarred"]);
  });

  it("a tap inside one tick with the arrow clear only swishes", () => {
    const { cues, played } = heard(tap(2), LANES_CLEAR);
    expect(cues).toEqual(["laneStart"]);
    expect(played).toEqual(["laneStart"]);
  });

  it("a tap toward the clear side of a barred road only swishes", () => {
    const left: ScriptEntry[] = [
      [2, "laneLeft", "press"],
      [2, "laneLeft", "release"],
    ];
    expect(heard(left, BUSY).played).toEqual(["laneStart"]);
  });

  it("a key held for five ticks warns once", () => {
    const held: ScriptEntry[] = [
      [2, "laneRight", "press"],
      [7, "laneRight", "release"],
    ];
    const { cues, played } = heard(held, BUSY);
    expect(cues).toEqual(["laneStart", "laneBarred"]);
    expect(played).toEqual(["laneBarred"]);
  });

  it("a remembered press warns when it is made, not again when it is granted", () => {
    const wish = { side: "right", ticksLeft: LANE_WISH_TICKS } as const;
    const crossing = { to: 2, ticksLeft: 60, solidCrossed: false };
    expect(pair({}, { laneWish: wish })).toEqual(["laneBarred"]);
    expect(
      pair({ laneWish: wish }, { laneWish: { ...wish, ticksLeft: 29 } }),
    ).toEqual([]);
    expect(pair({ laneWish: wish }, { laneChange: crossing })).toEqual([
      "laneStart",
    ]);
    expect(pair({}, { laneWish: { ...wish, side: "left" } })).toEqual([]);
  });
});
