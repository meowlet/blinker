import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { RunState } from "./run-state";
import {
  codesOf,
  drive,
  patchSegment,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { LANE_CHANGE_TICKS, SIGNAL_MIN_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const level = buildLevel(straightRoad());
const ROAD = level.start.segmentId;

type Key = "laneLeft" | "laneRight";
type Options = {
  signal?: "off" | "left" | "right";
  signalTicksBefore?: number;
  press?: Key;
  lane?: number;
  speed?: number;
  posM?: number;
  after?: number;
  then?: ScriptEntry[];
  on?: Level;
};

function change(o: Options = {}): RunState {
  const press = o.press ?? "laneRight";
  const signal = o.signal ?? (press === "laneLeft" ? "left" : "right");
  const wait = o.signalTicksBefore ?? SIGNAL_MIN_TICKS;
  const script: ScriptEntry[] = [
    [wait, press, "press"],
    [wait, press, "release"],
    ...(o.then ?? []).map(([tick, command, kind]): ScriptEntry => [
      wait + tick,
      command,
      kind,
    ]),
  ];
  if (signal !== "off")
    script.unshift([
      0,
      signal === "left" ? "signalLeft" : "signalRight",
      "press",
    ]);
  const on = o.on ?? level;
  const from = startInLane(on, {
    lane: o.lane ?? 0,
    speed: o.speed ?? kmh(50),
    pos: metres(o.posM ?? 100),
  });
  return drive(on, script, wait + (o.after ?? LANE_CHANGE_TICKS), from);
}

function laneOf(state: RunState): number {
  const { place } = state.car;
  if (place.kind !== "segment") throw new Error("the car left the segment");
  return place.lane;
}

function withSolid(boundary: number, fromM: number, toM: number): Level {
  return patchSegment(level, ROAD, {
    solid: [{ boundary, from: metres(fromM), to: metres(toM) }],
  });
}

describe("the indicator at the start of a lane change", () => {
  it("is in time after a second", () => {
    expect(codesOf(change({ signalTicksBefore: 60 }))).toEqual([]);
    expect(codesOf(change({ press: "laneLeft", lane: 1 }))).toEqual([]);
  });

  it("is late before a second", () => {
    const late = change({ signalTicksBefore: 59 });
    expect(late.penalties).toEqual([{ code: "LATE_SIGNAL", tick: 59 }]);
  });

  it("is missing when it is off", () => {
    expect(codesOf(change({ signal: "off" }))).toEqual(["NO_SIGNAL"]);
  });

  it("is wrong when it shows the other side", () => {
    const wrong = change({ signal: "left", press: "laneRight" });
    expect(codesOf(wrong)).toEqual(["WRONG_SIGNAL"]);
  });

  it("is not judged when the press starts no change", () => {
    const stopped = change({ signal: "off", speed: 0 });
    expect(stopped.car.laneChange).toBeNull();
    expect(stopped.penalties).toEqual([]);
  });
});

describe("a lane change", () => {
  it("takes 60 ticks", () => {
    const almost = change({ after: 59 });
    expect(laneOf(almost)).toBe(0);
    expect(almost.car.laneChange).toMatchObject({ to: 1, ticksLeft: 1 });
    expect(laneOf(change({ after: 60 }))).toBe(1);
    expect(change({ after: 60 }).car.laneChange).toBeNull();
  });

  it("ends with the indicator off", () => {
    expect(change().car).toMatchObject({
      signal: "off",
      signalTicks: 0,
      laneChange: null,
    });
    expect(change({ after: 59 }).car.signal).toBe("right");
  });

  it("does not start while the car stands still", () => {
    expect(change({ speed: 0, after: 1 }).car.laneChange).toBeNull();
  });

  it("does not start over on a second press of the same key", () => {
    const again: ScriptEntry[] = [
      [10, "laneRight", "press"],
      [10, "laneRight", "release"],
    ];
    expect(laneOf(change({ then: again, after: 59 }))).toBe(0);
    const done = change({ then: again, after: 60 });
    expect(laneOf(done)).toBe(1);
    expect(done.car.laneChange).toBeNull();
  });

  it("leaves the input state untouched", () => {
    const from = startInLane(level, { speed: kmh(50), pos: metres(100) });
    const before = structuredClone(from);
    drive(level, [[0, "laneRight", "press"]], 5, from);
    expect(from).toEqual(before);
  });
});

describe("the opposite key during a lane change", () => {
  const back: ScriptEntry[] = [[20, "laneLeft", "press"]];

  it("returns the car to the old lane in the ticks already spent", () => {
    expect(change({ then: back, after: 39 }).car.laneChange).not.toBeNull();
    const done = change({ then: back, after: 40 });
    expect(laneOf(done)).toBe(0);
    expect(done.car).toMatchObject({ laneChange: null, signal: "off" });
    expect(done.penalties).toEqual([]);
  });

  it("makes the old lane the target", () => {
    const turned = change({ then: back, after: 21 });
    expect(laneOf(turned)).toBe(1);
    expect(turned.car.laneChange).toMatchObject({ to: 0, ticksLeft: 19 });
  });

  it("keeps the penalty of the start and adds none", () => {
    const state = change({ signal: "off", then: back, after: 40 });
    expect(codesOf(state)).toEqual(["NO_SIGNAL"]);
  });

  it("can be undone by the first key", () => {
    const forth: ScriptEntry[] = [...back, [30, "laneRight", "press"]];
    expect(laneOf(change({ then: forth, after: 79 }))).toBe(0);
    const done = change({ then: forth, after: 80 });
    expect(laneOf(done)).toBe(1);
    expect(done.car.laneChange).toBeNull();
    expect(done.penalties).toEqual([]);
  });

  it("ends the change at once when pressed in the tick it starts", () => {
    const state = change({
      signal: "off",
      then: [[0, "laneLeft", "press"]],
      after: 1,
    });
    expect(laneOf(state)).toBe(0);
    expect(state.car.laneChange).toBeNull();
    expect(codesOf(state)).toEqual(["NO_SIGNAL"]);
  });
});

describe("a solid line", () => {
  const solid = withSolid(1, 100, 200);

  it("is crossed when the change runs into it", () => {
    const state = change({ on: solid, posM: 80 });
    expect(codesOf(state)).toEqual(["SOLID_LINE"]);
    expect(state.penalties[0]?.tick).toBeGreaterThan(SIGNAL_MIN_TICKS);
  });

  it("is crossed when the change starts on it", () => {
    const state = change({ on: solid, posM: 150, signalTicksBefore: 0 });
    expect(state.penalties).toEqual([
      { code: "LATE_SIGNAL", tick: 0 },
      { code: "SOLID_LINE", tick: 0 },
    ]);
  });

  it("is not crossed when the change ends before it", () => {
    expect(codesOf(change({ on: solid, posM: 50 }))).toEqual([]);
  });

  it("is not crossed when it lies between two other lanes", () => {
    const state = change({ on: withSolid(0, 100, 200), posM: 80 });
    expect(codesOf(state)).toEqual([]);
  });

  it("counts once for a change that is taken back", () => {
    const back: ScriptEntry[] = [[40, "laneLeft", "press"]];
    const state = change({ on: solid, posM: 80, then: back, after: 80 });
    expect(codesOf(state)).toEqual(["SOLID_LINE"]);
    expect(state.car.laneChange).toBeNull();
  });

  it("counts again for the next change", () => {
    const second: ScriptEntry[] = [
      [100, "signalLeft", "press"],
      [160, "laneLeft", "press"],
    ];
    const state = change({ on: solid, posM: 80, then: second, after: 250 });
    expect(codesOf(state)).toEqual(["SOLID_LINE", "SOLID_LINE"]);
  });

  it("in the centre is crossed by a change into the oncoming lane", () => {
    const centre = change({
      on: withSolid(0, 100, 200),
      posM: 80,
      press: "laneLeft",
    });
    expect(codesOf(centre)).toEqual(["SOLID_LINE"]);
    const divider = change({ on: solid, posM: 80, press: "laneLeft" });
    expect(codesOf(divider)).toEqual([]);
    expect(laneOf(divider)).toBe(-1);
  });
});
