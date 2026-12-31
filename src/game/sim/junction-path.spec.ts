import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, teeJunction } from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf } from "./level";
import type { RunState } from "./run-state";
import {
  drive,
  driveUntil,
  hold,
  nearEndOf,
  onSegment,
  patchConnector,
  patchSegment,
} from "./testing";
import { kmh, metres } from "./units";

const cross = buildLevel(crossroads());
const tee = buildLevel(teeJunction());
const SOUTH = 0;
const NORTH = 4;
const LENGTH = segmentOf(cross, SOUTH).length;
const STRAIGHT = connectorOf(junctionOf(cross, 0), 2);

describe("the end of a segment", () => {
  it("stops a car that has chosen no exit before the line", () => {
    const end = segmentOf(tee, 0).length;
    const from = nearEndOf(tee, 0, { back: metres(150), speed: kmh(50) });
    const coasting = drive(tee, [], 3000, from);
    expect(coasting.car.speed).toBe(0);
    expect(coasting.car.place).toMatchObject({ kind: "segment", id: 0 });
    expect(coasting.car.place.pos).toBeLessThanOrEqual(end);
    expect(coasting.car.place.pos).toBeGreaterThan(end - metres(1));
    expect(coasting.penalties).toEqual([]);
    const pushing = drive(tee, hold("throttle"), 3000, from);
    expect(pushing.car.speed).toBe(0);
    expect(pushing.car.place).toMatchObject({ kind: "segment", pos: end });
  });

  it("lets a waiting car go once it chooses an exit", () => {
    const waiting = nearEndOf(tee, 0, { back: 0 });
    const state = driveUntil(tee, waiting, (s) => onSegment(s, 4), [
      [0, "exitRight", "press"],
      [0, "throttle", "press"],
    ]);
    expect(state.car.place).toMatchObject({ kind: "segment", id: 4, lane: 0 });
  });

  it("keeps a car at the line until it moves, whatever exit it has", () => {
    const waiting = nearEndOf(cross, SOUTH, { back: 0, exit: 2 });
    expect(drive(cross, [], 30, waiting).car.place).toEqual(waiting.car.place);
  });

  it("does not slow a car that has an exit", () => {
    const from = nearEndOf(cross, SOUTH, {
      back: metres(100),
      speed: kmh(50),
      exit: 2,
    });
    const state = driveUntil(cross, from, (s) => onSegment(s, NORTH));
    expect(state.car.speed).toBe(kmh(50));
    expect(state.penalties).toEqual([]);
  });

  it("stops a car on the kerb, which has no way across", () => {
    const kerb = [{ from: 0, to: LENGTH, noStopping: false }];
    const level = patchSegment(cross, SOUTH, { kerb });
    const from = nearEndOf(level, SOUTH, {
      lane: 2,
      back: metres(40),
      speed: kmh(20),
      exit: 2,
    });
    const stopped = drive(level, hold("throttle"), 2000, from);
    expect(stopped.car.speed).toBe(0);
    expect(stopped.car.place).toMatchObject({ lane: 2, pos: LENGTH });
    const out = driveUntil(level, stopped, (s) => onSegment(s, NORTH), [
      [stopped.tick, "laneLeft", "press"],
      [stopped.tick, "throttle", "press"],
    ]);
    expect(out.car.place).toMatchObject({ id: NORTH, lane: 1 });
  });
});

describe("a car crossing a junction", () => {
  const speed = 50_000;

  it("carries the rest of the tick onto the connector", () => {
    const from = nearEndOf(cross, SOUTH, { back: 10_000, speed, exit: 2 });
    expect(drive(cross, [], 1, from).car.place).toEqual({
      kind: "connector",
      id: STRAIGHT.id,
      junctionId: 0,
      pos: 40_000,
    });
  });

  it("takes the connector of the lane it is in", () => {
    const from = nearEndOf(cross, SOUTH, { lane: 1, speed, exit: 1 });
    expect(drive(cross, [], 1, from).car.place).toMatchObject({ id: 5 });
  });

  it("stays on the segment when it reaches the line exactly", () => {
    const from = nearEndOf(cross, SOUTH, { back: speed, speed, exit: 2 });
    const state = drive(cross, [], 1, from);
    expect(state.car.place).toMatchObject({ kind: "segment", pos: LENGTH });
    expect(drive(cross, [], 1, state).car.place).toMatchObject({
      kind: "connector",
      pos: speed,
    });
  });

  it("carries the rest of the tick onto the next segment", () => {
    const from = nearEndOf(cross, SOUTH, { speed, exit: 2 });
    const state: RunState = {
      ...from,
      car: {
        ...from.car,
        signal: "left",
        signalTicks: 10,
        place: {
          kind: "connector",
          id: STRAIGHT.id,
          junctionId: 0,
          pos: STRAIGHT.length - 10_000,
        },
      },
    };
    expect(drive(cross, [], 1, state).car).toMatchObject({
      place: { kind: "segment", id: NORTH, lane: 0, pos: 40_000 },
      signal: "off",
      signalTicks: 0,
      exit: null,
    });
  });

  it("neither loses nor gains distance on the way", () => {
    const back = metres(7) + 123;
    const from = nearEndOf(cross, SOUTH, { back, speed, exit: 2 });
    const state = driveUntil(cross, from, (s) => onSegment(s, NORTH));
    const travelled = back + STRAIGHT.length + state.car.place.pos;
    expect(travelled).toBe((state.tick - from.tick) * speed);
  });

  it("crosses a connector shorter than one tick of travel in that tick", () => {
    const short = patchConnector(cross, 0, STRAIGHT.id, { length: 15_000 });
    const from = nearEndOf(short, SOUTH, { back: 10_000, speed, exit: 2 });
    expect(drive(short, [], 1, from).car.place).toEqual({
      kind: "segment",
      id: NORTH,
      lane: 0,
      pos: 25_000,
    });
  });

  it("obeys the pedals on the connector", () => {
    const from = nearEndOf(cross, SOUTH, { speed: kmh(20), exit: 2 });
    const entered = drive(cross, [], 1, from);
    const faster = drive(cross, [[1, "throttle", "press"]], 30, entered);
    expect(faster.car.place.kind).toBe("connector");
    expect(faster.car.speed).toBeGreaterThan(kmh(20));
    const stopped = drive(cross, [[1, "brake", "press"]], 200, entered);
    expect(stopped.car.place.kind).toBe("connector");
    expect(stopped.car.speed).toBe(0);
  });

  it("stops for what blocks the lane it will arrive in", () => {
    const at = metres(3);
    const blocked = patchSegment(cross, NORTH, { laneEnds: [{ lane: 0, at }] });
    const from = nearEndOf(blocked, SOUTH, {
      back: metres(20),
      speed: kmh(90),
      exit: 2,
    });
    let state = from;
    for (let n = 0; n < 1500; n++) {
      state = drive(blocked, [[from.tick, "throttle", "press"]], 1, state);
      if (onSegment(state, NORTH)) expect(state.car.place.pos <= at).toBe(true);
    }
    expect(state.car).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: NORTH, pos: at },
    });
  });

  it("leaves the state it was given untouched", () => {
    const from = nearEndOf(cross, SOUTH, { speed, exit: 2 });
    const before = structuredClone(from);
    const next = drive(cross, [], 1, from);
    expect(from).toEqual(before);
    expect(next.car.place.kind).toBe("connector");
  });
});

describe("the oncoming lane at the end of a segment", () => {
  it("voids the run of a car that crosses the line in it", () => {
    const from = nearEndOf(cross, SOUTH, { lane: -1, speed: kmh(30), exit: 2 });
    const state = drive(cross, [], 1, from);
    expect(state.status).toBe("voided");
    expect(state.car.place).toMatchObject({ kind: "segment", pos: LENGTH });
  });

  it("voids the run of a car with no exit too", () => {
    const from = nearEndOf(tee, 0, {
      lane: -1,
      back: metres(50),
      speed: kmh(30),
    });
    const state = driveUntil(tee, from, (s) => s.status !== "running");
    expect(state.status).toBe("voided");
  });

  it("voids the run of a car that settles in it mid-change at the line", () => {
    const from = nearEndOf(cross, SOUTH, {
      speed: kmh(30),
      exit: 2,
      laneChange: { to: -1, ticksLeft: 40, solidCrossed: true },
    });
    expect(drive(cross, [], 1, from).status).toBe("voided");
  });

  it("does not void a car in its own lane", () => {
    const from = nearEndOf(cross, SOUTH, { speed: kmh(30), exit: 2 });
    expect(drive(cross, [], 1, from).status).toBe("running");
    const before = nearEndOf(cross, SOUTH, {
      lane: -1,
      back: metres(50),
      speed: kmh(30),
      exit: 2,
    });
    expect(drive(cross, [], 1, before).status).toBe("running");
  });
});
