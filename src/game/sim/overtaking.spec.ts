import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import type { RunState } from "./run-state";
import {
  codesOf,
  drive,
  npcOf,
  patchSegment,
  startInLane,
  withNpcs,
  type ScriptEntry,
} from "./testing";
import { CAR_LENGTH, SPEEDING_TICKS } from "./tuning";
import { kmh, metres } from "./units";

const one = buildLevel(straightRoad({ lanes: 1 }));
const LENGTH = segmentOf(one, 0).length;
const FROM = metres(100);

const OUT_AND_BACK: ScriptEntry[] = [
  [0, "signalLeft", "press"],
  [60, "laneLeft", "press"],
  [240, "signalRight", "press"],
  [300, "laneRight", "press"],
];

function overtake(o: { oncomingAtM: number; centreSolid?: boolean }): RunState {
  const solid = [{ from: metres(90), to: metres(140), boundary: 0 }];
  const on = o.centreSolid ? patchSegment(one, 0, { solid }) : one;
  const { level, state } = withNpcs(
    on,
    startInLane(on, { pos: FROM, speed: kmh(50) }),
    [
      { segmentId: 0, pos: FROM + metres(28), kmh: 20 },
      { segmentId: 1, pos: LENGTH - FROM - metres(o.oncomingAtM), kmh: 50 },
    ],
  );
  return drive(level, OUT_AND_BACK, 450, state);
}

describe("overtaking through the oncoming lane", () => {
  it("ends back in the lane, ahead of the slow vehicle, when the oncoming one is far", () => {
    const state = overtake({ oncomingAtM: 600 });
    expect(state.status).toBe("running");
    expect(state.car.laneChange).toBeNull();
    expect(state.car.place).toMatchObject({ kind: "segment", id: 0, lane: 0 });
    expect(state.car.place.pos - CAR_LENGTH).toBeGreaterThan(
      npcOf(state).place.pos,
    );
    expect(codesOf(state)).toEqual([]);
  });

  it("was in the oncoming lane on the way", () => {
    const { level, state } = withNpcs(
      one,
      startInLane(one, { pos: FROM, speed: kmh(50) }),
      [],
    );
    const out = drive(level, OUT_AND_BACK, 200, state);
    expect(out.car.place).toMatchObject({ lane: -1 });
  });

  it("crashes into an oncoming vehicle that is near", () => {
    const state = overtake({ oncomingAtM: 120 });
    expect(state.status).toBe("crashed");
    expect(state.tick).toBeGreaterThan(150);
    expect(state.tick).toBeLessThan(300);
  });

  it("costs SOLID_LINE where the centre line is solid", () => {
    const state = overtake({ centreSolid: true, oncomingAtM: 600 });
    expect(state.status).toBe("running");
    expect(codesOf(state)).toEqual(["SOLID_LINE"]);
  });

  it("is refused on a road with a median", () => {
    const median = buildLevel(straightRoad({ median: true }));
    const from = startInLane(median, { pos: FROM, speed: kmh(30) });
    const state = drive(median, OUT_AND_BACK, 61, from);
    expect(state.car.laneChange).toBeNull();
    expect(state.car.place).toMatchObject({ lane: 0 });
    expect(codesOf(state)).toEqual([]);
  });
});

describe("the speed limit in the oncoming lane", () => {
  const slowBack = patchSegment(one, 1, {
    limits: [
      { from: 0, mkmh: kmh(50) },
      { from: metres(500), mkmh: kmh(30) },
    ],
  });

  function cruise(lane: number, fromM: number): string[] {
    const from = startInLane(slowBack, {
      lane,
      pos: metres(fromM),
      speed: kmh(50),
    });
    return codesOf(drive(slowBack, [], SPEEDING_TICKS + 5, from));
  }

  it("is the limit of the opposite segment at the same spot", () => {
    expect(LENGTH - metres(200)).toBeGreaterThan(metres(500));
    expect(cruise(-1, 200)).toEqual(["SPEEDING"]);
    expect(cruise(-1, 700)).toEqual([]);
  });

  it("does not apply to a car in its own lane", () => {
    expect(cruise(0, 200)).toEqual([]);
  });

  it("applies once the car is more than half way into the oncoming lane", () => {
    const from = startInLane(slowBack, { pos: metres(200), speed: kmh(50) });
    const leaving = (ticksLeft: number) =>
      codesOf(
        drive(slowBack, [], SPEEDING_TICKS + 5, {
          ...from,
          car: {
            ...from.car,
            laneChange: { to: -1, ticksLeft, solidCrossed: true },
          },
        }),
      );
    expect(leaving(30)).toEqual(["SPEEDING"]);
    const starting = {
      ...from,
      car: {
        ...from.car,
        laneChange: { to: -1, ticksLeft: 59, solidCrossed: true },
      },
    };
    expect(drive(slowBack, [], 28, starting).car.speedingTicks).toBe(0);
    expect(drive(slowBack, [], 29, starting).car.speedingTicks).toBe(1);
  });
});
