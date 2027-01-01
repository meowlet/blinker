import { describe, expect, it } from "vitest";

import { segmentOf } from "./level";
import { solidInChange } from "./lane-wish";
import { drive, patchSegment, type ScriptEntry } from "./testing";
import { ROAD, from, laneOf, right, three } from "./testing-lanes";
import { ACCEL, LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

describe("a solid line within the room of a lane change", () => {
  const road = {
    ...segmentOf(three, ROAD),
    solid: [{ boundary: 2, from: metres(200), to: metres(300) }],
  };
  const speed = kmh(50);
  const gained = (ACCEL * LANE_CHANGE_TICKS * (LANE_CHANGE_TICKS + 1)) / 2;
  const reach = speed * LANE_CHANGE_TICKS + gained;

  it("counts from the last unit a car that speeds up all the way could reach", () => {
    expect(solidInChange(road, 2, metres(200) - reach, speed)).toBe(true);
    expect(solidInChange(road, 2, metres(200) - reach - 1, speed)).toBe(false);
  });

  it("counts up to the last unit of the line and no further", () => {
    expect(solidInChange(road, 2, metres(300), speed)).toBe(true);
    expect(solidInChange(road, 2, metres(300) + 1, speed)).toBe(false);
  });

  it("does not count on another boundary", () => {
    expect(solidInChange(road, 1, metres(250), speed)).toBe(false);
  });
});

describe("a second press that is dropped when the first change ends", () => {
  const twice: ScriptEntry[] = [right(0), right(10)];

  it("leaves the indicator off when a solid line is in the way of the second change", () => {
    const on = patchSegment(three, ROAD, {
      solid: [{ boundary: 2, from: metres(120), to: metres(200) }],
    });
    const start = from(on, { lane: 0, pos: metres(100) });
    const ended = drive(on, twice, LANE_CHANGE_TICKS, start);
    expect(laneOf(ended)).toBe(1);
    expect(ended.car).toMatchObject({
      laneChange: null,
      laneWish: null,
      signal: "off",
      signalTicks: 0,
    });
    expect(drive(on, twice, 300, start).penalties).toEqual([]);
  });

  it("is dropped when the car comes to a stop on the very tick the first change ends", () => {
    const stopsAt = (ticks: number) => {
      const script: ScriptEntry[] = [...twice, [0, "brake", "press"]];
      let speed = kmh(5);
      for (; speed < kmh(60); speed += 100) {
        const start = from(three, { lane: 0, pos: metres(100), speed });
        const before = drive(three, script, ticks - 1, start);
        const at = drive(three, script, ticks, start);
        if (before.car.speed > 0 && at.car.speed === 0)
          return { start, script };
      }
      throw new Error("no speed stops the car on that tick");
    };
    const { start, script } = stopsAt(LANE_CHANGE_TICKS);
    const ended = drive(three, script, LANE_CHANGE_TICKS, start);
    expect(laneOf(ended)).toBe(1);
    expect(ended.car).toMatchObject({ laneChange: null, laneWish: null });
    const later = drive(three, script, LANE_CHANGE_TICKS + 120, start);
    expect(laneOf(later)).toBe(1);
    expect(later.car.laneChange).toBeNull();
    expect(later.penalties).toEqual([]);
  });
});
