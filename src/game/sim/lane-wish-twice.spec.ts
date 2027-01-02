import { describe, expect, it } from "vitest";

import { drive, type ScriptEntry } from "./testing";
import {
  KERB,
  KERB_LANE,
  SPEED,
  from,
  laneOf,
  left,
  right,
  three,
  two,
} from "./testing-lanes";
import { LANE_CHANGE_TICKS, LANE_WISH_TICKS } from "./tuning";
import { metres } from "./units";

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

  it("leaves the indicator running through both changes and off after them", () => {
    const second = drive(three, twice, LANE_CHANGE_TICKS + 20, start);
    expect(second.car.laneChange).toMatchObject({ to: 2 });
    expect(second.car.signal).toBe("right");
    expect(second.car.signalTicks).toBe(100 + LANE_CHANGE_TICKS + 20);
    const end = drive(three, twice, 2 * LANE_CHANGE_TICKS, start);
    expect(laneOf(end)).toBe(2);
    expect(end.car.signal).toBe("off");
    expect(end.car.signalTicks).toBe(0);
    expect(end.penalties).toEqual([]);
  });

  it.each([1, 5, 10, 20, 28])(
    "costs nothing when the kerb opens %i ticks after the first change",
    (late) => {
      const early = from(two, {
        lane: 0,
        pos: KERB.from - (LANE_CHANGE_TICKS - 1 + late) * SPEED,
      });
      const end = drive(two, twice, 400, early);
      expect(end.penalties).toEqual([]);
      expect(laneOf(end)).toBe(1);
    },
  );
});
