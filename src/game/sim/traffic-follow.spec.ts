import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { initialState, type Place, type RunState } from "./run-state";
import {
  drive,
  hold,
  npcOf,
  startInLane,
  withNpcs,
  type NpcSeed,
} from "./testing";
import { CAR_LENGTH } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad());

function gapM(state: RunState, behind = 0): number {
  const ahead = state.car.place.pos - CAR_LENGTH;
  return (ahead - npcOf(state, behind).place.pos) / metres(1);
}

function npcBehindPlayerStopped(ticks: number, npc: Partial<NpcSeed> = {}) {
  const { level, state } = withNpcs(
    road,
    startInLane(road, { pos: metres(200) }),
    [{ segmentId: 0, pos: metres(100), kmh: 50, ...npc }],
  );
  return drive(level, [], ticks, state);
}

function playerRunsIntoSlowNpc(): RunState {
  const { level, state } = withNpcs(
    road,
    startInLane(road, { pos: metres(100), speed: kmh(50) }),
    [{ segmentId: 0, pos: metres(140), kmh: 10 }],
  );
  return drive(level, hold("throttle"), seconds(10), state);
}

describe("a vehicle behind another", () => {
  it("stops by itself behind a standing car", () => {
    const state = npcBehindPlayerStopped(seconds(30));
    expect(state.status).toBe("running");
    expect(npcOf(state).speed).toBe(0);
    expect(gapM(state)).toBeGreaterThanOrEqual(5);
    expect(gapM(state)).toBeLessThan(5.01);
  });

  it("keeps at least 5 m at every tick on the way", () => {
    for (let ticks = 0; ticks < seconds(30); ticks += 7) {
      const state = npcBehindPlayerStopped(ticks);
      expect(state.status).toBe("running");
      expect(gapM(state)).toBeGreaterThanOrEqual(5);
    }
  });

  it("passes a car that stands in the next lane", () => {
    const state = npcBehindPlayerStopped(seconds(30), { lane: 1 });
    expect(npcOf(state).speed).toBe(kmh(50));
    expect(gapM(state)).toBeLessThan(0);
  });

  it("follows a slower vehicle at 5 m or more", () => {
    const { level, state } = withNpcs(road, initialState(road), [
      { segmentId: 0, pos: metres(200), kmh: 20 },
      { segmentId: 0, pos: metres(100), kmh: 50 },
    ]);
    let next = state;
    for (let n = 0; n < seconds(40); n++) {
      next = drive(level, [], 1, next);
      const gap =
        npcOf(next, 0).place.pos - CAR_LENGTH - npcOf(next, 1).place.pos;
      expect(gap).toBeGreaterThanOrEqual(metres(5));
    }
    expect(npcOf(next, 1).speed).toBe(kmh(20));
  });

  it("stops behind a car that is half way out of its lane", () => {
    const from = startInLane(road, { lane: 1, pos: metres(120) });
    const { level, state } = withNpcs(
      road,
      {
        ...from,
        car: {
          ...from.car,
          laneChange: { to: 0, ticksLeft: 89, solidCrossed: false },
        },
      },
      [{ segmentId: 0, pos: metres(100), kmh: 50, lane: 1 }],
    );
    const during = drive(level, [], 80, state);
    expect(during.status).toBe("running");
    expect(during.car.laneChange).not.toBeNull();
    expect(gapM(during)).toBeGreaterThanOrEqual(5);
    const after = drive(level, [], seconds(15), state);
    expect(after.status).toBe("running");
    expect(gapM(after)).toBeLessThan(0);
  });
});

describe("the player's car behind a vehicle", () => {
  it("is not braked for it and crashes", () => {
    const state = playerRunsIntoSlowNpc();
    expect(state.status).toBe("crashed");
    expect(state.car.speed).toBeGreaterThan(kmh(50));
  });
});

describe("a vehicle on a connector behind a standing car", () => {
  it("stops 5 m behind it on the connector", () => {
    const cross = buildLevel(crossroads());
    const from = startInLane(cross);
    const ahead: Place = {
      kind: "connector",
      junctionId: 0,
      id: 2,
      pos: metres(18),
    };
    const { level, state } = withNpcs(
      cross,
      { ...from, car: { ...from.car, place: ahead } },
      [
        {
          segmentId: 0,
          pos: segmentOf(cross, 0).length - metres(30),
          kmh: 30,
          exits: [2],
        },
      ],
    );
    const end = drive(level, [], seconds(20), state);
    expect(end.status).toBe("running");
    expect(npcOf(end)).toMatchObject({
      speed: 0,
      place: {
        kind: "connector",
        id: 2,
        pos: metres(18) - CAR_LENGTH - metres(5),
      },
    });
  });
});

describe("two vehicles that stand on the same spot", () => {
  it("drive off one behind the other, the earlier one first", () => {
    const { level, state } = withNpcs(road, initialState(road), [
      { segmentId: 0, pos: metres(100), kmh: 30, speedKmh: 0 },
      { segmentId: 0, pos: metres(100), kmh: 30, speedKmh: 0 },
    ]);
    const end = drive(level, [], seconds(20), state);
    const [first, second] = [npcOf(end, 0), npcOf(end, 1)];
    expect(first.speed).toBe(kmh(30));
    expect(second.speed).toBe(kmh(30));
    expect(first.place.pos - second.place.pos).toBeGreaterThanOrEqual(
      CAR_LENGTH + metres(5),
    );
  });
});
