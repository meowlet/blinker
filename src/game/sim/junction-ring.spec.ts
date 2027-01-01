import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { withRoad } from "@/game/levels/build/testing";
import { roundabout } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { Car, RunState } from "./run-state";
import {
  bonusesOf,
  codesOf,
  drive,
  driveUntil,
  coming,
  nearEndOf,
  onSegment,
  withNpcs,
} from "./testing";
import { kmh } from "./units";

const ring = buildLevel(roundabout());
const APPROACH = 0;
const ARC = 8;
const NEXT_ARC = 9;
const WAY_OUT = 6;
const STAY = 0;
const LEAVE = 1;

type Signalled = { signal?: Car["signal"]; ticks?: number };

function cross(
  from: number,
  o: Signalled & { lane: number; exit: number; on?: Level },
): RunState {
  const level = o.on ?? ring;
  const start = nearEndOf(level, from, {
    lane: o.lane,
    speed: kmh(20),
    exit: o.exit,
    signal: o.signal ?? "off",
    signalTicks: o.signal ? (o.ticks ?? 60) : 0,
  });
  const entered = drive(level, [], 1, start);
  expect(entered.car.place.kind).toBe("connector");
  return driveUntil(level, entered, (s) => onSegment(s));
}

const enterRing = (o: Signalled = {}) =>
  cross(APPROACH, { lane: 1, exit: STAY, ...o });
const leaveRingFrom = (o: Signalled & { lane: number }) =>
  cross(ARC, { exit: LEAVE, ...o });

describe("entering a roundabout", () => {
  it("earns ROUNDABOUT_SIGNAL with the left indicator on in time", () => {
    const state = enterRing({ signal: "left" });
    expect(state.bonuses).toEqual([{ code: "ROUNDABOUT_SIGNAL", tick: 0 }]);
    expect(state.penalties).toEqual([]);
    expect(state.car.place).toMatchObject({ id: ARC, lane: 1 });
    expect(state.car.signal).toBe("off");
  });

  it("earns nothing and costs nothing without it", () => {
    for (const o of [
      {},
      { signal: "right" },
      { signal: "left", ticks: 59 },
    ] as const) {
      const state = enterRing(o);
      expect(state.bonuses).toEqual([]);
      expect(state.penalties).toEqual([]);
    }
  });

  it("is still WRONG_LANE from a lane whose arrows do not allow it", () => {
    const arrows = withRoad(roundabout(), "south", {
      laneArrows: { forward: [["left"], ["straight"]] },
    });
    const state = cross(APPROACH, {
      lane: 0,
      exit: STAY,
      on: buildLevel(arrows),
    });
    expect(codesOf(state)).toEqual(["WRONG_LANE"]);
  });
});

describe("leaving a roundabout", () => {
  it("earns ROUNDABOUT_SIGNAL with the right indicator on in time", () => {
    const state = leaveRingFrom({ lane: 1, signal: "right" });
    expect(bonusesOf(state)).toEqual(["ROUNDABOUT_SIGNAL"]);
    expect(state.penalties).toEqual([]);
    expect(state.car.place).toMatchObject({ id: WAY_OUT, lane: 1 });
  });

  it("earns nothing and costs nothing without it", () => {
    for (const o of [
      {},
      { signal: "left" },
      { signal: "right", ticks: 59 },
    ] as const) {
      const state = leaveRingFrom({ lane: 1, ...o });
      expect(state.bonuses).toEqual([]);
      expect(state.penalties).toEqual([]);
      expect(state.car.place).toMatchObject({ id: WAY_OUT });
    }
  });

  it("is made from the inner lane into the left lane of a road with two lanes", () => {
    const state = leaveRingFrom({ lane: 0, signal: "right" });
    expect(state.car.place).toMatchObject({
      kind: "segment",
      id: WAY_OUT,
      lane: 0,
    });
    expect(bonusesOf(state)).toEqual(["ROUNDABOUT_SIGNAL"]);
    expect(state.penalties).toEqual([]);
  });

  it("is NO_YIELD from the inner lane across a vehicle that stays in the outer lane", () => {
    const from = nearEndOf(ring, ARC, {
      lane: 0,
      speed: kmh(20),
      exit: LEAVE,
      signal: "right",
      signalTicks: 60,
    });
    const cut = (exits: number[], lane: number) => {
      const beside = coming(ring, ARC, 60, 20, { lane, exits });
      const { level, state } = withNpcs(ring, from, [beside]);
      return codesOf(drive(level, [], 1, state));
    };
    expect(cut([STAY], 1)).toEqual(["NO_YIELD"]);
    expect(cut([LEAVE], 1)).toEqual([]);
    expect(cut([STAY], 0)).toEqual([]);
  });

  it("is missed from the inner lane when the road out has one lane: the car stays on the ring", () => {
    const narrow = buildLevel(
      withRoad(roundabout(), "east", { lanes: [1, 1] }),
    );
    const state = cross(ARC, {
      lane: 0,
      exit: LEAVE,
      signal: "right",
      on: narrow,
    });
    expect(state.car.place).toMatchObject({
      kind: "segment",
      id: NEXT_ARC,
      lane: 0,
    });
    expect(state.bonuses).toEqual([]);
    expect(state.penalties).toEqual([]);
    const outer = cross(ARC, {
      lane: 1,
      exit: LEAVE,
      signal: "right",
      on: narrow,
    });
    expect(outer.car.place).toMatchObject({ id: WAY_OUT, lane: 0 });
  });
});

describe("staying on a roundabout", () => {
  it("is the default and neither earns nor costs anything, signal or not", () => {
    const arrived = enterRing();
    expect(arrived.car.exit).toBe(STAY);
    for (const signal of ["off", "left", "right"] as const) {
      const state = cross(ARC, { lane: 1, exit: STAY, signal });
      expect(state.car.place).toMatchObject({ id: NEXT_ARC, lane: 1 });
      expect(state.bonuses).toEqual([]);
      expect(state.penalties).toEqual([]);
    }
  });
});
