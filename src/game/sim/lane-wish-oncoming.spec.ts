import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import type { Car, RunState } from "./run-state";
import { drive, nearEndOf, type ScriptEntry } from "./testing";
import {
  ROAD,
  SPEED,
  from,
  laneOf,
  left,
  right,
  three,
  two,
} from "./testing-lanes";
import { LANE_CHANGE_TICKS, LANE_WISH_TICKS } from "./tuning";
import { kmh, metres } from "./units";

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

function staysOnItsSide(
  on: Level,
  script: readonly ScriptEntry[],
  start: RunState,
): RunState {
  let state = start;
  for (let n = 0; n < 300; n++) {
    state = drive(on, script, 1, state);
    const { place, laneChange, laneWish } = state.car;
    if (place.kind !== "segment") continue;
    const lane = laneChange?.to ?? place.lane;
    expect(place.lane).toBeGreaterThanOrEqual(0);
    expect(lane).toBeGreaterThanOrEqual(0);
    if (laneWish?.side === "left") expect(lane).toBeGreaterThan(0);
  }
  return state;
}

describe("a single press that is refused", () => {
  const cross = buildLevel(crossroads());
  const one = buildLevel(straightRoad({ lanes: 1 }));
  const median = buildLevel(straightRoad({ median: true }));
  const shown: Partial<Car> = { signal: "left", signalTicks: 100 };

  it("does not fire into the oncoming lane when the car coasts up to a junction", () => {
    const near = nearEndOf(cross, 0, {
      back: metres(3),
      speed: kmh(12),
      exit: 2,
      ...shown,
    });
    const refused = drive(cross, [left(0)], 1, near);
    expect(refused.car.laneChange).toBeNull();
    expect(refused.car.laneWish).toBeNull();
    expect(staysOnItsSide(cross, [left(0)], near).status).not.toBe("voided");
  });

  it.each(
    [8, 10, 12, 15].flatMap((speed) =>
      [1, 2, 3, 4]
        .filter((back) => kmh(speed) * LANE_CHANGE_TICKS > metres(back))
        .map((back): [number, number] => [speed, back]),
    ),
  )(
    "does not fire with the brake held at %i km/h, %i m before a junction",
    (speed, back) => {
      const near = nearEndOf(cross, 0, {
        back: metres(back),
        speed: kmh(speed),
        exit: 2,
        ...shown,
      });
      const script: ScriptEntry[] = [left(0), [0, "brake", "press"]];
      expect(drive(cross, script, 1, near).car.laneChange).toBeNull();
      expect(staysOnItsSide(cross, script, near).status).not.toBe("voided");
    },
  );

  it("takes the car from the kerb of a one-lane road to its lane and no further", () => {
    const rolling = from(
      one,
      { lane: 1, pos: metres(20), speed: kmh(15) },
      shown,
    );
    const twice: ScriptEntry[] = [left(0), [1, "laneLeft", "release"], left(5)];
    expect(laneOf(staysOnItsSide(one, [left(0)], rolling))).toBe(0);
    expect(laneOf(staysOnItsSide(one, twice, rolling))).toBe(0);
  });

  it("takes the car from the middle of three lanes to the first and no further", () => {
    const start = from(three, { lane: 1, pos: metres(100) }, shown);
    const twice: ScriptEntry[] = [
      left(0),
      [1, "laneLeft", "release"],
      left(10),
    ];
    expect(laneOf(staysOnItsSide(three, twice, start))).toBe(0);
  });

  it("towards a median drops a press remembered for the other side", () => {
    const length = segmentOf(median, ROAD).length;
    const near = from(median, { lane: 0, pos: length - metres(5) });
    const waiting = drive(median, [right(0)], 1, near);
    expect(waiting.car.laneWish).toMatchObject({ side: "right" });
    const after = drive(median, [right(0), left(1)], 2, near);
    expect(after.car.laneWish).toBeNull();
    expect(after.car.laneChange).toBeNull();
    expect(after.penalties).toEqual([]);
  });

  it("towards a median just before a kerb leaves nothing remembered", () => {
    const kerb = segmentOf(median, ROAD).kerb[1] ?? { from: 0 };
    const early = from(median, { lane: 0, pos: kerb.from - 10 * SPEED });
    const pressed = drive(median, [left(0)], 1, early);
    expect(pressed.car.laneWish).toBeNull();
    expect(pressed.car.laneChange).toBeNull();
  });
});
