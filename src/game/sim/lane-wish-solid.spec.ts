import { describe, expect, it } from "vitest";

import { codesOf, drive, hold, patchSegment } from "./testing";
import {
  KERB,
  KERB_LANE,
  ROAD,
  SHOWN,
  beforeKerb,
  from,
  laneOf,
  right,
  three,
  two,
} from "./testing-lanes";
import { LANE_CHANGE_TICKS } from "./tuning";
import { metres } from "./units";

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
    ["the line is at the very end of that room", solid(15.5, 30)],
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

  it("never crosses a line 15.5 m ahead even with the throttle held", () => {
    const on = solid(15.5, 30);
    const script = [right(0), ...hold("throttle")];
    const end = drive(
      on,
      script,
      21 + LANE_CHANGE_TICKS,
      beforeKerb(20, SHOWN, on),
    );
    expect(codesOf(end)).not.toContain("SOLID_LINE");
    expect(laneOf(end)).toBe(1);
  });

  it("is carried out when the line ended behind the car", () => {
    const on = solid(-30, -1);
    const end = drive(
      on,
      [right(0)],
      21 + LANE_CHANGE_TICKS,
      beforeKerb(20, SHOWN, on),
    );
    expect(laneOf(end)).toBe(KERB_LANE);
    expect(end.penalties).toEqual([]);
  });
});
