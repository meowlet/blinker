import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import {
  drive,
  hold,
  npcOf,
  startInLane,
  withNpcs,
  type NpcSeed,
} from "./testing";
import { AUTO_STOP_DECEL, CAR_LENGTH } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad());
const lit = buildLevel(crossroads({ lights: true }));
const SOUTH = 0;
const LINE = segmentOf(lit, SOUTH).length;
const YELLOW = seconds(8);
const RED = seconds(11);
const GREEN_AGAIN = seconds(22);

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

function approaching(o: { tick: number; backM: number; on?: Level }) {
  const placed = withNpcs(o.on ?? lit, initialState(o.on ?? lit), [
    { segmentId: SOUTH, pos: LINE - metres(o.backM), kmh: 50, exits: [2] },
  ]);
  return { level: placed.level, state: { ...placed.state, tick: o.tick } };
}

function npcAtRedLight(): RunState {
  const { level, state } = approaching({ tick: RED, backM: 60 });
  return drive(level, [], seconds(10), state);
}

describe("a vehicle at a traffic light", () => {
  it("stands at the line while the light is red", () => {
    const state = npcAtRedLight();
    expect(npcOf(state).speed).toBe(0);
    expect(npcOf(state).place).toEqual({
      kind: "segment",
      id: SOUTH,
      lane: 0,
      pos: LINE,
    });
  });

  it("slows down for the line no harder than twice the automatic stop", () => {
    const { level, state } = approaching({ tick: RED, backM: 60 });
    let next = state;
    for (let n = 0; n < seconds(10); n++) {
      const before = npcOf(next).speed;
      next = drive(level, [], 1, next);
      expect(before - npcOf(next).speed).toBeLessThanOrEqual(
        2 * AUTO_STOP_DECEL,
      );
    }
  });

  it("drives on when the light turns green", () => {
    const { level, state } = approaching({ tick: RED, backM: 60 });
    const waiting = drive(level, [], GREEN_AGAIN - RED, state);
    expect(npcOf(waiting).place.pos).toBe(LINE);
    const gone = drive(level, [], seconds(5), waiting);
    expect(npcOf(gone).place).not.toMatchObject({ kind: "segment", id: SOUTH });
  });

  it("drives through a green light without slowing", () => {
    const { level, state } = approaching({ tick: 0, backM: 60 });
    const through = drive(level, [], seconds(6), state);
    expect(npcOf(through).speed).toBe(kmh(50));
    expect(npcOf(through).place).not.toMatchObject({ id: SOUTH });
  });

  it("stops for a yellow light it can stop for", () => {
    const { level, state } = approaching({ tick: YELLOW, backM: 60 });
    const stopped = drive(level, [], seconds(10), state);
    expect(npcOf(stopped).speed).toBe(0);
    expect(npcOf(stopped).place.pos).toBe(LINE);
  });

  it("keeps its speed through a yellow light that comes too late to stop for", () => {
    const { level, state } = approaching({ tick: YELLOW - 1, backM: 6 });
    let next = state;
    for (let n = 0; n < seconds(2); n++) {
      next = drive(level, [], 1, next);
      expect(npcOf(next).speed).toBe(kmh(50));
    }
    expect(npcOf(next).place.kind).toBe("connector");
  });

  it("ignores a junction without lights", () => {
    const plain = buildLevel(crossroads());
    const { level, state } = approaching({ tick: RED, backM: 60, on: plain });
    const through = drive(level, [], seconds(6), state);
    expect(npcOf(through).speed).toBe(kmh(50));
  });
});
