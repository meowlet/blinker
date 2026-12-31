import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import { patchSegment, drive, type ScriptEntry } from "./testing";
import {
  KERB_LANE,
  ROAD,
  beforeKerb,
  everChanges,
  from,
  laneOf,
  left,
  right,
  two,
} from "./testing-lanes";
import { LANE_WISH_TICKS } from "./tuning";
import { kmh, metres } from "./units";

describe("a press a moment before the lane opens", () => {
  it("starts the change on the tick the lane is there", () => {
    const early = beforeKerb(20);
    const waiting = drive(two, [right(0)], 20, early);
    expect(waiting.car.laneChange).toBeNull();
    expect(waiting.car.laneWish).toEqual({ side: "right", ticksLeft: 11 });
    const begun = drive(two, [right(0)], 21, early);
    expect(begun.car.laneChange).toMatchObject({ to: KERB_LANE });
    expect(begun.car.laneWish).toBeNull();
    expect(begun.penalties).toEqual([]);
  });

  it("works from as far as half a second away, and no further", () => {
    const edge = beforeKerb(LANE_WISH_TICKS);
    expect(drive(two, [right(0)], 1, edge).car.laneWish).not.toBeNull();
    expect(everChanges(two, [right(0)], edge)).toBe(true);
    const far = beforeKerb(LANE_WISH_TICKS + 1);
    expect(drive(two, [right(0)], 1, far).car.laneWish).toBeNull();
    expect(everChanges(two, [right(0)], far)).toBe(false);
  });

  it("is not remembered for a side that has no lane", () => {
    const median = buildLevel(straightRoad({ median: true }));
    const inner = from(median, { lane: 0, pos: metres(100) });
    expect(drive(median, [left(0)], 1, inner).car.laneWish).toBeNull();
  });

  it("judges the indicator when the change starts, not when the key went down", () => {
    const dark = beforeKerb(20, {});
    const inTime: ScriptEntry[] = [[0, "signalRight", "press"], right(45)];
    const lit = beforeKerb(65, {});
    const begun = drive(two, inTime, 66, lit);
    expect(begun.car.laneChange).toMatchObject({ to: KERB_LANE });
    expect(begun.penalties).toEqual([]);
    const late: ScriptEntry[] = [[30, "signalRight", "press"], right(45)];
    expect(drive(two, late, 66, lit).penalties).toEqual([
      { code: "LATE_SIGNAL", tick: 65 },
    ]);
    expect(drive(two, [right(0)], 21, dark).penalties).toEqual([
      { code: "NO_SIGNAL", tick: 20 },
    ]);
  });
});

describe("a press where the lane has no room yet", () => {
  const pieces = (nextM: number) =>
    patchSegment(two, ROAD, {
      kerb: [
        { from: metres(100), to: metres(105), noStopping: false },
        { from: metres(nextM), to: metres(300), noStopping: false },
      ],
    });
  const at = (on: Level) => from(on, { lane: 1, pos: metres(100) });

  it("starts the change once there is room, within half a second", () => {
    const on = pieces(106);
    const refused = drive(on, [right(0)], 1, at(on));
    expect(refused.car.laneChange).toBeNull();
    expect(refused.car.laneWish).toEqual({
      side: "right",
      ticksLeft: LANE_WISH_TICKS,
    });
    const begun = drive(on, [right(0)], 27, at(on));
    expect(begun.car.laneChange).toMatchObject({ to: KERB_LANE });
    expect(begun.car.place.pos).toBeGreaterThanOrEqual(metres(106));
    expect(begun.penalties).toEqual([]);
  });

  it("is forgotten after 30 ticks without room", () => {
    const on = pieces(108);
    const last = drive(on, [right(0)], 30, at(on));
    expect(last.car.laneWish).toEqual({ side: "right", ticksLeft: 1 });
    const gone = drive(on, [right(0)], 31, at(on));
    expect(gone.car.laneWish).toBeNull();
    expect(gone.car.laneChange).toBeNull();
    expect(everChanges(on, [right(0)], at(on))).toBe(false);
    const again: ScriptEntry[] = [
      right(0),
      [1, "laneRight", "release"],
      right(40),
    ];
    expect(everChanges(on, again, at(on))).toBe(true);
  });
});

describe("the opposite key while a press is remembered", () => {
  it("drops it and is obeyed itself", () => {
    const early = beforeKerb(20, { signal: "left", signalTicks: 100 });
    const script = [right(0), left(5)];
    const turned = drive(two, script, 6, early);
    expect(turned.car.laneWish).toBeNull();
    expect(turned.car.laneChange).toMatchObject({ to: 0 });
    const end = drive(two, script, 200, early);
    expect(laneOf(end)).toBe(0);
    expect(end.penalties).toEqual([]);
  });

  it("is not needed for the remembered press to work", () => {
    expect(laneOf(drive(two, [right(0)], 200, beforeKerb(20)))).toBe(KERB_LANE);
  });
});

describe("a remembered press and a car that stands still", () => {
  const on = patchSegment(two, ROAD, {
    kerb: [
      { from: metres(100), to: metres(100.1), noStopping: false },
      { from: metres(100.5), to: metres(300), noStopping: false },
    ],
  });
  const slow = () => from(on, { lane: 1, pos: metres(100), speed: kmh(6) });

  it("is dropped on the tick the car has stopped", () => {
    const script: ScriptEntry[] = [right(0), [0, "brake", "press"]];
    let state = drive(on, script, 1, slow());
    expect(state.car.laneWish).not.toBeNull();
    while (state.car.speed > 0) state = drive(on, script, 1, state);
    expect(state.tick).toBeLessThan(LANE_WISH_TICKS);
    expect(drive(on, script, 1, state).car.laneWish).toBeNull();
    const off: ScriptEntry[] = [
      ...script,
      [state.tick + 2, "brake", "release"],
      [state.tick + 2, "throttle", "press"],
    ];
    expect(everChanges(on, off, state)).toBe(false);
  });

  it("is kept while the car rolls on, and carried out", () => {
    const rolling = drive(on, [right(0)], 10, slow());
    expect(rolling.car.laneWish).toEqual({ side: "right", ticksLeft: 21 });
    expect(everChanges(on, [right(0)], slow())).toBe(true);
  });

  it("is not made by a press while standing", () => {
    const parked = from(two, { lane: 1, pos: metres(100), speed: 0 });
    const pressed = drive(two, [left(0)], 1, parked);
    expect(pressed.car.laneChange).toBeNull();
    expect(pressed.car.laneWish).toBeNull();
  });
});
