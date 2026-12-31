import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { withRoad } from "@/game/levels/build/testing";
import { crossroads } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { Car, RunState } from "./run-state";
import {
  codesOf,
  drive,
  driveUntil,
  nearEndOf,
  onSegment,
  patchSegment,
} from "./testing";
import { kmh } from "./units";

const cross = buildLevel(
  withRoad(crossroads(), "south", {
    laneArrows: {
      forward: [
        ["uturn", "left"],
        ["straight", "right"],
      ],
    },
  }),
);
const SOUTH = 0;
const EXITS = { uturn: 0, left: 1, straight: 2, right: 3 };

type Turning = {
  lane: number;
  exit: keyof typeof EXITS;
  signal?: Car["signal"];
  ticks?: number;
  kmh?: number;
  on?: Level;
  laneChange?: Car["laneChange"];
};

function approach(o: Turning): RunState {
  return nearEndOf(o.on ?? cross, SOUTH, {
    lane: o.lane,
    speed: kmh(o.kmh ?? 25),
    exit: EXITS[o.exit],
    signal: o.signal ?? "off",
    signalTicks: o.signal ? (o.ticks ?? 60) - 1 : 0,
    laneChange: o.laneChange ?? null,
  });
}

function turn(o: Turning): RunState {
  const level = o.on ?? cross;
  const entered = drive(level, [], 1, approach(o));
  expect(entered.car.place.kind).toBe("connector");
  return driveUntil(level, entered, (s) => onSegment(s));
}

describe("a turn at a junction", () => {
  it("costs nothing from the right lane with the signal on in time", () => {
    const left = turn({ lane: 0, exit: "left", signal: "left" });
    expect(left.penalties).toEqual([]);
    expect(left.bonuses).toEqual([]);
    expect(left.car.place).toMatchObject({ kind: "segment", id: 2, lane: 0 });
    expect(codesOf(turn({ lane: 1, exit: "right", signal: "right" }))).toEqual(
      [],
    );
    expect(
      codesOf(turn({ lane: 0, exit: "uturn", signal: "left", kmh: 15 })),
    ).toEqual([]);
    expect(codesOf(turn({ lane: 1, exit: "straight", kmh: 50 }))).toEqual([]);
  });

  it("is WRONG_LANE from a lane whose arrows do not allow it", () => {
    const wrong = turn({ lane: 1, exit: "left", signal: "left" });
    expect(wrong.penalties).toEqual([{ code: "WRONG_LANE", tick: 0 }]);
    expect(codesOf(turn({ lane: 0, exit: "straight", kmh: 50 }))).toEqual([
      "WRONG_LANE",
    ]);
  });

  it("is NO_SIGNAL with the indicator off", () => {
    expect(codesOf(turn({ lane: 0, exit: "left" }))).toEqual(["NO_SIGNAL"]);
    expect(codesOf(turn({ lane: 1, exit: "right" }))).toEqual(["NO_SIGNAL"]);
    expect(codesOf(turn({ lane: 0, exit: "uturn", kmh: 15 }))).toEqual([
      "NO_SIGNAL",
    ]);
  });

  it("is WRONG_SIGNAL with the other indicator on", () => {
    expect(codesOf(turn({ lane: 0, exit: "left", signal: "right" }))).toEqual([
      "WRONG_SIGNAL",
    ]);
    expect(codesOf(turn({ lane: 1, exit: "right", signal: "left" }))).toEqual([
      "WRONG_SIGNAL",
    ]);
    expect(
      codesOf(turn({ lane: 0, exit: "uturn", signal: "right", kmh: 15 })),
    ).toEqual(["WRONG_SIGNAL"]);
  });

  it("is LATE_SIGNAL when the indicator has been on for under a second at the line", () => {
    const late = { lane: 0, exit: "left", signal: "left" } as const;
    expect(codesOf(turn({ ...late, ticks: 59 }))).toEqual(["LATE_SIGNAL"]);
    expect(codesOf(turn({ ...late, ticks: 60 }))).toEqual([]);
  });

  it("is SIGNAL_NO_TURN when going straight with an indicator on", () => {
    const on = turn({ lane: 1, exit: "straight", signal: "right", kmh: 50 });
    expect(codesOf(on)).toEqual(["SIGNAL_NO_TURN"]);
    const brief = turn({
      lane: 1,
      exit: "straight",
      signal: "left",
      ticks: 1,
      kmh: 50,
    });
    expect(codesOf(brief)).toEqual(["SIGNAL_NO_TURN"]);
  });

  it("gives one signal penalty at most, next to WRONG_LANE", () => {
    expect(codesOf(turn({ lane: 1, exit: "left" }))).toEqual([
      "WRONG_LANE",
      "NO_SIGNAL",
    ]);
  });

  it("switches the indicator off after the turn and keeps it on during it", () => {
    const from = approach({ lane: 0, exit: "left", signal: "left" });
    const entered = drive(cross, [], 1, from);
    expect(entered.car).toMatchObject({ signal: "left", signalTicks: 60 });
    const done = driveUntil(cross, entered, (s) => onSegment(s));
    expect(done.car).toMatchObject({ signal: "off", signalTicks: 0 });
  });

  it("counts the signal of a lane change cut short at the line for the turn", () => {
    const laneChange = { to: 0, ticksLeft: 30, solidCrossed: true };
    const cut = turn({ lane: 1, exit: "left", signal: "left", laneChange });
    expect(codesOf(cut)).toEqual([]);
    const wrong = turn({ lane: 1, exit: "left", signal: "right", laneChange });
    expect(codesOf(wrong)).toEqual(["WRONG_SIGNAL"]);
  });

  it("does not call that signal SIGNAL_NO_TURN when the car goes straight", () => {
    const laneChange = { to: 1, ticksLeft: 30, solidCrossed: true };
    const cut = turn({
      lane: 0,
      exit: "straight",
      signal: "right",
      kmh: 50,
      laneChange,
    });
    expect(codesOf(cut)).toEqual([]);
    expect(cut.car.place).toMatchObject({ id: 4, lane: 1 });
  });
});

describe("a no-entry road", () => {
  const barred = patchSegment(cross, 2, { noEntry: true });

  it("is NO_ENTRY at the moment the car arrives on it", () => {
    const state = turn({ lane: 0, exit: "left", signal: "left", on: barred });
    expect(codesOf(state)).toEqual(["NO_ENTRY"]);
    expect(state.penalties[0]?.tick).toBe(state.tick - 1);
  });

  it("costs nothing to pass by", () => {
    const state = turn({ lane: 1, exit: "straight", kmh: 50, on: barred });
    expect(state.penalties).toEqual([]);
  });
});
