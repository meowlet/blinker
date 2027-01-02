import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf } from "./level";
import type { Car, Place, RunState } from "./run-state";
import {
  drive,
  driveUntil,
  onSegment,
  startInLane,
  withNpcs,
  type NpcSeed,
} from "./testing";
import { CAR_LENGTH } from "./tuning";
import { kmh, metres } from "./units";

const cross = buildLevel(crossroads());

type Point = readonly [number, number];

function distance(from: Point, to: Point): number {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  return Math.sqrt(dx * dx + dy * dy);
}

function parked(place: Place): NpcSeed {
  return { segmentId: 0, pos: 0, kmh: 0, place };
}

function meet(car: Partial<Car>, npcs: NpcSeed[]): RunState {
  const from = startInLane(cross);
  const placed = withNpcs(
    cross,
    { ...from, car: { ...from.car, ...car } },
    npcs,
  );
  return drive(placed.level, [], 1, placed.state);
}

describe("a car and a vehicle on connectors", () => {
  const junction = junctionOf(cross, 0);
  const NORTHBOUND = 2;
  const WESTBOUND = 10;
  const on = (id: number, pos: number): Place => ({
    kind: "connector",
    junctionId: 0,
    id,
    pos,
  });
  const npcOn = (id: number, pos: number) => [parked(on(id, pos))];

  function pointAt(id: number, pos: number): [number, number] {
    const { shape, length } = connectorOf(junction, id);
    const spans = shape.slice(1).map((to, n) => {
      const from = shape[n] ?? to;
      return distance(from, to);
    });
    let rest = (pos / length) * spans.reduce((sum, span) => sum + span, 0);
    for (const [n, span] of spans.entries()) {
      const from = shape[n];
      const to = shape[n + 1];
      if (!from || !to) break;
      if (rest <= span) {
        const part = span > 0 ? rest / span : 0;
        return [
          from[0] + (to[0] - from[0]) * part,
          from[1] + (to[1] - from[1]) * part,
        ];
      }
      rest -= span;
    }
    return shape.at(-1) ?? [0, 0];
  }

  function whereTheyCross(a: number, b: number): [number, number] {
    let best: [number, number] = [0, 0];
    let nearest = Infinity;
    const grid = metres(0.25);
    for (let p = 0; p <= connectorOf(junction, a).length; p += grid) {
      for (let q = 0; q <= connectorOf(junction, b).length; q += grid) {
        const gap = distance(pointAt(a, p), pointAt(b, q));
        if (gap < nearest) [nearest, best] = [gap, [p, q]];
      }
    }
    expect(nearest).toBeLessThan(500);
    return best;
  }

  it("crash on the same connector when they overlap", () => {
    const car = { place: on(NORTHBOUND, metres(10)) };
    expect(meet(car, npcOn(NORTHBOUND, metres(12))).status).toBe("crashed");
    const clear = npcOn(NORTHBOUND, metres(10) + CAR_LENGTH);
    expect(meet(car, clear).status).toBe("running");
  });

  it("crash where two conflicting connectors cross", () => {
    expect(connectorOf(junction, NORTHBOUND).conflicts).toContain(WESTBOUND);
    const [p, q] = whereTheyCross(NORTHBOUND, WESTBOUND);
    const state = meet({ place: on(NORTHBOUND, p) }, npcOn(WESTBOUND, q));
    expect(state.status).toBe("crashed");
  });

  it("crash when one is with its middle on the crossing point", () => {
    const [p, q] = whereTheyCross(NORTHBOUND, WESTBOUND);
    const car = { place: on(NORTHBOUND, p + CAR_LENGTH / 2) };
    expect(meet(car, npcOn(WESTBOUND, q)).status).toBe("crashed");
    const other = npcOn(WESTBOUND, q + CAR_LENGTH / 2);
    expect(meet({ place: on(NORTHBOUND, p) }, other).status).toBe("crashed");
  });

  it("do not crash on conflicting connectors when one has passed the crossing point", () => {
    const [p, q] = whereTheyCross(NORTHBOUND, WESTBOUND);
    const past = npcOn(WESTBOUND, q + CAR_LENGTH + metres(2.5));
    expect(meet({ place: on(NORTHBOUND, p) }, past).status).toBe("running");
    const short = { place: on(NORTHBOUND, p - metres(2.5)) };
    expect(meet(short, npcOn(WESTBOUND, q)).status).toBe("running");
  });

  it("crash side by side where two connectors leave the same lane", () => {
    const RIGHT = 3;
    expect(connectorOf(junction, NORTHBOUND).conflicts).not.toContain(RIGHT);
    const car = { place: on(NORTHBOUND, metres(1)) };
    expect(meet(car, npcOn(RIGHT, metres(2))).status).toBe("crashed");
    const turned = npcOn(RIGHT, connectorOf(junction, RIGHT).length);
    expect(meet(car, turned).status).toBe("running");
  });

  it("do not crash on connectors that do not conflict", () => {
    const [p] = whereTheyCross(NORTHBOUND, WESTBOUND);
    expect(connectorOf(junction, NORTHBOUND).conflicts).not.toContain(7);
    const state = meet({ place: on(NORTHBOUND, p) }, npcOn(7, metres(5)));
    expect(state.status).toBe("running");
  });

  function crossBehind(npcStartsAtM: number): RunState {
    const from = startInLane(cross, {
      pos: segmentOf(cross, 0).length - 1,
      speed: kmh(30),
    });
    const { level, state } = withNpcs(cross, from, [
      {
        segmentId: 3,
        pos: 0,
        kmh: 30,
        exits: [2],
        place: on(WESTBOUND, metres(npcStartsAtM)),
      },
    ]);
    return driveUntil(
      level,
      state,
      (s) => s.status !== "running" || onSegment(s, 4),
    );
  }

  it("lets the car cross behind a vehicle that is nearly through", () => {
    const state = crossBehind(18);
    expect(state.status).toBe("running");
    expect(state.car.place).toMatchObject({ kind: "segment", id: 4 });
  });

  it("crashes the car that crosses in front of a vehicle", () => {
    expect(crossBehind(2).status).toBe("crashed");
  });
});
