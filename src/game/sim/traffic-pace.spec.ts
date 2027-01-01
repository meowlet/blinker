import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads, straightRoad } from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
import { paceBefore } from "./pace";
import { initialState, type RunState } from "./run-state";
import { drive, npcOf, patchSegment, withNpcs, type NpcSeed } from "./testing";
import { AUTO_STOP_DECEL } from "./tuning";
import { kmh, metres, seconds } from "./units";

const road = buildLevel(straightRoad({ lengthM: 2000, limitKmh: 50 }));
const zoned = patchSegment(road, 0, {
  limits: [
    { from: 0, mkmh: kmh(80) },
    { from: metres(600), mkmh: kmh(30) },
  ],
});
const curved = patchSegment(
  patchSegment(road, 0, { limits: [{ from: 0, mkmh: kmh(80) }] }),
  0,
  {
    curves: [{ from: metres(600), to: metres(700), safeMkmh: kmh(40) }],
  },
);

function watch(level: Level, seeds: NpcSeed[], ticks: number): RunState[] {
  const placed = withNpcs(level, initialState(level), seeds);
  const states = [placed.state];
  for (let n = 0; n < ticks; n++)
    states.push(drive(placed.level, [], 1, states[n] ?? placed.state));
  return states;
}

function fast(level: Level): RunState[] {
  return watch(level, [{ segmentId: 0, pos: metres(100), kmh: 80 }], 2400);
}

function speedsWithin(states: RunState[], fromM: number, toM: number) {
  return states.flatMap((state) => {
    const npc = state.npcs[0];
    const pos = npc?.place.kind === "segment" ? npc.place.pos : -1;
    return npc && pos >= metres(fromM) && pos <= metres(toM) ? [npc.speed] : [];
  });
}

function hardestBrake(states: RunState[]): number {
  return Math.max(
    ...states.slice(1).map((state, n) => {
      const before = states[n]?.npcs[0]?.speed ?? 0;
      return before - (state.npcs[0]?.speed ?? before);
    }),
  );
}

describe("a vehicle that would like to drive faster than the road allows", () => {
  it("keeps to the limit of its road", () => {
    const speeds = fast(road).map((state) => state.npcs[0]?.speed ?? 0);
    expect(Math.max(...speeds.slice(300))).toBe(kmh(50));
    expect(Math.min(...speeds.slice(300))).toBe(kmh(50));
  });

  it("drives as fast as it likes where the limit allows it", () => {
    expect(Math.max(...speedsWithin(fast(zoned), 0, 500))).toBe(kmh(80));
  });

  it("is down to a lower limit where that limit starts, without braking hard", () => {
    const states = fast(zoned);
    const inside = speedsWithin(states, 600, 2000);
    expect(inside.length).toBeGreaterThan(100);
    expect(Math.max(...inside)).toBeLessThan(kmh(30) + AUTO_STOP_DECEL);
    expect(inside.at(-1)).toBe(kmh(30));
    expect(Math.max(...speedsWithin(states, 400, 520))).toBe(kmh(80));
    expect(hardestBrake(states)).toBeLessThanOrEqual(AUTO_STOP_DECEL + 2);
  });

  it("takes a curve at its safe speed and speeds up again behind it", () => {
    const states = fast(curved);
    const inside = speedsWithin(states, 600, 700);
    expect(inside.length).toBeGreaterThan(100);
    expect(Math.max(...inside)).toBeLessThan(kmh(40) + AUTO_STOP_DECEL);
    expect(Math.min(...inside)).toBe(kmh(40));
    expect(Math.max(...speedsWithin(states, 700, 860))).toBeGreaterThan(
      kmh(60),
    );
    expect(hardestBrake(states)).toBeLessThanOrEqual(AUTO_STOP_DECEL + 2);
  });

  it("takes a curve more slowly on a slippery road", () => {
    const inside = speedsWithin(fast({ ...curved, grip: 700 }), 600, 700);
    expect(Math.max(...inside)).toBeLessThan(kmh(28) + AUTO_STOP_DECEL);
    expect(Math.min(...inside)).toBe(kmh(28));
  });
});

describe("the pace before a slower place", () => {
  it("is the slower speed at that place and rises with the distance to it", () => {
    const at = (m: number) =>
      paceBefore(zoned, { kind: "segment", id: 0, lane: 0, pos: metres(m) }, 0);
    expect(at(600)).toBe(kmh(30));
    expect(at(700)).toBe(kmh(30));
    expect(at(599)).toBeGreaterThan(kmh(30));
    expect(at(500)).toBeGreaterThan(at(599));
    expect(at(0)).toBe(kmh(80));
  });

  it("forgets a slow stretch once the vehicle is past it", () => {
    const rising = patchSegment(road, 0, {
      limits: [
        { from: 0, mkmh: kmh(30) },
        { from: metres(600), mkmh: kmh(80) },
      ],
    });
    const at = (m: number) =>
      paceBefore(
        rising,
        { kind: "segment", id: 0, lane: 0, pos: metres(m) },
        0,
      );
    expect(at(599)).toBe(kmh(30));
    expect(at(600)).toBe(kmh(80));
    expect(at(601)).toBe(kmh(80));
    expect(at(1200)).toBe(kmh(80));
  });

  it("is the safe speed of a turn, further off by the way still to go to it", () => {
    const cross = buildLevel(crossroads());
    const centre = junctionOf(cross, 0);
    const left = connectorOf(centre, 1);
    const place = { kind: "connector", id: 1, junctionId: 0, pos: 0 } as const;
    expect(paceBefore(cross, place, 0)).toBe(left.safeMkmh);
    expect(paceBefore(cross, place, metres(20))).toBeGreaterThan(left.safeMkmh);
  });
});

describe("a vehicle that turns left on green while another drives up to a red light", () => {
  const lit = buildLevel(crossroads({ lights: true }));
  const unlit = buildLevel(crossroads());
  const NORTH_IN = 5;
  const WEST_IN = 3;
  const slowest = (level: Level) => {
    const line = (id: number) => segmentOf(level, id).length;
    const states = watch(
      level,
      [
        {
          segmentId: NORTH_IN,
          pos: line(NORTH_IN) - metres(25),
          kmh: 30,
          exits: [1],
        },
        {
          segmentId: WEST_IN,
          pos: line(WEST_IN) - metres(45),
          kmh: 50,
          exits: [2],
        },
      ],
      seconds(5),
    );
    return Math.min(...states.map((state) => npcOf(state).speed));
  };

  it("has the other one facing red", () => {
    const centre = junctionOf(lit, 0);
    expect(lightAt(centre, NORTH_IN, 0)).toBe("green");
    expect(lightAt(centre, WEST_IN, seconds(5))).toBe("red");
    expect(connectorOf(centre, 17)).toMatchObject({ from: NORTH_IN });
    expect(connectorOf(centre, 17).yieldTo).toContain(10);
  });

  it("does not stop for it", () => {
    expect(slowest(lit)).toBeGreaterThan(kmh(10));
  });

  it("stops for it where there are no lights", () => {
    expect(slowest(unlit)).toBe(0);
  });
});
