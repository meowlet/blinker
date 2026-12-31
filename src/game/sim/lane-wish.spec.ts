import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import type { Car, RunState } from "./run-state";
import {
  codesOf,
  drive,
  nearEndOf,
  patchSegment,
  startInLane,
  type ScriptEntry,
} from "./testing";
import { LANE_CHANGE_TICKS, LANE_WISH_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const two = buildLevel(straightRoad());
const three = buildLevel(straightRoad({ lanes: 3 }));
const ROAD = two.start.segmentId;
const KERB_LANE = segmentOf(two, ROAD).lanes;
const KERB = segmentOf(two, ROAD).kerb[1] ?? { from: 0, to: 0 };
const SPEED = kmh(50);
const SHOWN: Partial<Car> = { signal: "right", signalTicks: 100 };

const right = (tick: number): ScriptEntry => [tick, "laneRight", "press"];
const left = (tick: number): ScriptEntry => [tick, "laneLeft", "press"];

function from(
  on: Level,
  o: { lane: number; pos: number; speed?: number },
  car: Partial<Car> = SHOWN,
): RunState {
  const state = startInLane(on, { speed: SPEED, ...o });
  return { ...state, car: { ...state.car, ...car } };
}

function laneOf(state: RunState): number {
  const { place } = state.car;
  if (place.kind !== "segment") throw new Error("the car left the segment");
  return place.lane;
}

function beforeKerb(ticks: number, car?: Partial<Car>, on = two): RunState {
  return from(on, { lane: 1, pos: KERB.from - ticks * SPEED }, car);
}

function everChanges(on: Level, script: ScriptEntry[], start: RunState) {
  let state = start;
  for (let n = 0; n < 200; n++) {
    state = drive(on, script, 1, state);
    if (state.car.laneChange !== null) return true;
  }
  return false;
}

describe("a second press of the same key during a lane change", () => {
  const start = from(three, { lane: 0, pos: metres(100) });
  const twice: ScriptEntry[] = [
    right(0),
    [1, "laneRight", "release"],
    right(10),
  ];

  it("is remembered until the change ends and then takes the car one lane further", () => {
    const during = drive(three, twice, 50, start);
    expect(during.car.laneWish).toEqual({
      side: "right",
      ticksLeft: LANE_WISH_TICKS,
    });
    const first = drive(three, twice, LANE_CHANGE_TICKS, start);
    expect(laneOf(first)).toBe(1);
    expect(first.car.laneWish).toBeNull();
    expect(first.car.laneChange).toMatchObject({
      to: 2,
      ticksLeft: LANE_CHANGE_TICKS,
    });
    expect(laneOf(drive(three, twice, 2 * LANE_CHANGE_TICKS - 1, start))).toBe(
      1,
    );
    const second = drive(three, twice, 2 * LANE_CHANGE_TICKS, start);
    expect(laneOf(second)).toBe(2);
    expect(second.car).toMatchObject({ laneChange: null, signal: "off" });
    expect(second.penalties).toEqual([]);
  });

  it("is not made up for a single press", () => {
    const once = drive(three, [right(0)], 2 * LANE_CHANGE_TICKS, start);
    expect(laneOf(once)).toBe(1);
    expect(once.car.laneChange).toBeNull();
  });

  it("is judged for its indicator like the first one", () => {
    const dark = from(three, { lane: 0, pos: metres(100) }, {});
    const end = drive(three, twice, 2 * LANE_CHANGE_TICKS, dark);
    expect(end.penalties).toEqual([
      { code: "NO_SIGNAL", tick: 0 },
      { code: "NO_SIGNAL", tick: LANE_CHANGE_TICKS - 1 },
    ]);
  });

  it("is dropped at the end of the change when the next lane is not there", () => {
    const start2 = from(two, { lane: 0, pos: metres(100) });
    const ended = drive(two, twice, LANE_CHANGE_TICKS, start2);
    expect(laneOf(ended)).toBe(1);
    expect(ended.car).toMatchObject({
      laneChange: null,
      laneWish: null,
      signal: "off",
    });
  });

  it("is dropped, not kept, when the next lane opens only a moment after the change", () => {
    const opensIn = (ticks: number) =>
      from(two, {
        lane: 0,
        pos: KERB.from - (LANE_CHANGE_TICKS - 1 + ticks) * SPEED,
      });
    const late = drive(two, twice, 300, opensIn(10));
    expect(laneOf(late)).toBe(1);
    expect(late.penalties).toEqual([]);
    const inTime = drive(two, twice, 2 * LANE_CHANGE_TICKS, opensIn(0));
    expect(laneOf(inTime)).toBe(KERB_LANE);
    expect(inTime.penalties).toEqual([]);
  });

  it("is dropped by the opposite key, which takes the car back", () => {
    const back = drive(three, [...twice, left(20)], 21, start);
    expect(back.car.laneWish).toBeNull();
    const end = drive(three, [...twice, left(20)], 200, start);
    expect(laneOf(end)).toBe(0);
    expect(end.car.laneChange).toBeNull();
  });
});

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

describe("a remembered press that would cross a solid line", () => {
  const solid = (fromM: number, toM: number) =>
    patchSegment(two, ROAD, {
      solid: [
        {
          boundary: KERB_LANE,
          from: KERB.from + metres(fromM),
          to: KERB.from + metres(toM),
        },
      ],
    });

  it.each([
    ["the change would start on the line", solid(-1, 30)],
    ["the change would run into the line", solid(10, 30)],
    ["the car could only reach the line by speeding up", solid(14.5, 30)],
  ])("is dropped when %s, with no penalty", (_, on) => {
    const early = beforeKerb(20, SHOWN, on);
    expect(drive(on, [right(0)], 20, early).car.laneWish).not.toBeNull();
    const dropped = drive(on, [right(0)], 21, early);
    expect(dropped.car.laneWish).toBeNull();
    expect(dropped.car.laneChange).toBeNull();
    const end = drive(on, [right(0)], 300, early);
    expect(end.penalties).toEqual([]);
    expect(laneOf(end)).toBe(1);
  });

  it("is carried out when the line starts beyond the change", () => {
    const on = solid(16, 30);
    const end = drive(
      on,
      [right(0)],
      21 + LANE_CHANGE_TICKS,
      beforeKerb(20, SHOWN, on),
    );
    expect(laneOf(end)).toBe(KERB_LANE);
    expect(end.penalties).toEqual([]);
  });

  it("would have cost SOLID_LINE had the key been pressed at that moment", () => {
    const on = solid(10, 30);
    const direct = drive(on, [right(20)], 300, beforeKerb(20, SHOWN, on));
    expect(codesOf(direct)).toEqual(["SOLID_LINE"]);
  });

  it("is dropped too for the second of two presses", () => {
    const on = patchSegment(three, ROAD, {
      solid: [{ boundary: 2, from: metres(120), to: metres(200) }],
    });
    const start = from(on, { lane: 0, pos: metres(100) });
    const end = drive(on, [right(0), right(10)], 300, start);
    expect(laneOf(end)).toBe(1);
    expect(end.penalties).toEqual([]);
    expect(end.car.laneWish).toBeNull();
  });
});

describe("a remembered press at a junction", () => {
  const cross = buildLevel(crossroads());

  it("is dropped when the car drives onto the connector", () => {
    const near = nearEndOf(cross, 0, {
      back: metres(3),
      speed: kmh(30),
      exit: 2,
    });
    const refused = drive(cross, [right(0)], 1, near);
    expect(refused.car.laneWish).toEqual({
      side: "right",
      ticksLeft: LANE_WISH_TICKS,
    });
    let state = refused;
    while (state.car.place.kind === "segment") {
      expect(state.car.laneWish).not.toBeNull();
      state = drive(cross, [], 1, state);
    }
    expect(state.tick).toBeLessThan(LANE_WISH_TICKS);
    expect(state.car.laneWish).toBeNull();
    const beyond = drive(cross, [], 400, state);
    expect(beyond.car.place.kind).toBe("segment");
    expect(laneOf(beyond)).toBe(0);
    expect(beyond.penalties).toEqual([]);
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

describe("the oncoming lane", () => {
  const one = buildLevel(straightRoad({ lanes: 1 }));
  const shown: Partial<Car> = { signal: "left", signalTicks: 100 };
  const twice: ScriptEntry[] = [left(0), [1, "laneLeft", "release"], left(10)];

  it("is not entered by a second press while the car pulls out from the kerb", () => {
    const rolling = from(
      one,
      { lane: 1, pos: metres(20), speed: kmh(20) },
      shown,
    );
    expect(drive(one, twice, 15, rolling).car.laneWish).toBeNull();
    const end = drive(one, twice, 300, rolling);
    expect(laneOf(end)).toBe(0);
    expect(end.car.laneChange).toBeNull();
    expect(end.penalties).toEqual([]);
  });

  it("is still entered by a press of its own", () => {
    const again: ScriptEntry[] = [
      left(0),
      [1, "laneLeft", "release"],
      [LANE_CHANGE_TICKS, "signalLeft", "press"],
      left(2 * LANE_CHANGE_TICKS + 10),
    ];
    const rolling = from(
      one,
      { lane: 1, pos: metres(20), speed: kmh(20) },
      shown,
    );
    const end = drive(one, again, 4 * LANE_CHANGE_TICKS, rolling);
    expect(laneOf(end)).toBe(-1);
    expect(end.penalties).toEqual([]);
  });

  it("is not remembered when a press towards it is refused", () => {
    const length = segmentOf(one, ROAD).length;
    const near = from(one, { lane: 0, pos: length - metres(5) }, shown);
    const refused = drive(one, [left(0)], 1, near);
    expect(refused.car.laneChange).toBeNull();
    expect(refused.car.laneWish).toBeNull();
    const kerbSide = from(two, {
      lane: 0,
      pos: segmentOf(two, ROAD).length - metres(5),
    });
    expect(drive(two, [right(0)], 1, kerbSide).car.laneWish).not.toBeNull();
  });
});
