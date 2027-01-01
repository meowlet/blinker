import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import { overlapping } from "./collision";
import { segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { startInLane, withNpcs } from "./testing";
import { kmh, metres, seconds } from "./units";

const ring = buildLevel(roundabout());
const ARCS = [8, 9, 10, 11];
const ARC = 8;
const INNER = 0;
const OUTER = 1;
const LEAVE = 1;
const SLOT = metres(9.5);
const ROUND = Array.from({ length: 40 }, () => 0);

function packed(lane: number, exits: number[]) {
  const seeds = ARCS.flatMap((arc) =>
    [0, SLOT].map((back) => ({
      segmentId: arc,
      lane,
      pos: segmentOf(ring, arc).length - back,
      kmh: 30,
      speedKmh: 0,
      exits,
    })),
  );
  return withNpcs(ring, initialState(ring), seeds);
}

function after(level: Level, from: RunState, ticks: number) {
  const arcs = new Map<number, Set<number>>();
  const overlaps: string[] = [];
  let state = from;
  let stillFor = 0;
  let longestStill = 0;
  for (let n = 0; n < ticks; n++) {
    state = { ...step(level, state, []), status: "running" };
    state.npcs.forEach((npc, index) => {
      if (npc.place.kind === "segment") {
        const seen = arcs.get(npc.spawn) ?? new Set<number>();
        arcs.set(npc.spawn, seen.add(npc.place.id));
      }
      for (const other of state.npcs.slice(index + 1))
        if (overlapping(level, npc, other))
          overlaps.push(`${state.tick}: ${npc.spawn} and ${other.spawn}`);
    });
    const moving = state.npcs.some((npc) => npc.speed > 0);
    stillFor = moving || state.npcs.length === 0 ? 0 : stillFor + 1;
    longestStill = Math.max(longestStill, stillFor);
  }
  return { state, arcs: [...arcs.values()], overlaps, longestStill };
}

describe("a ring lane with every slot taken", () => {
  it.each([
    ["outer", OUTER],
    ["inner", INNER],
  ])(
    "keeps going round in the %s lane when nobody leaves",
    (_, lane) => {
      const { level, state } = packed(lane, ROUND);
      const end = after(level, state, seconds(60));
      expect(end.state.npcs).toHaveLength(8);
      expect(end.longestStill).toBeLessThan(seconds(5));
      expect(end.arcs.every((seen) => seen.size === ARCS.length)).toBe(true);
      expect(end.overlaps).toEqual([]);
    },
    30_000,
  );

  it.each([
    ["outer", OUTER],
    ["inner", INNER],
  ])(
    "empties from the %s lane when each vehicle leaves at its third junction",
    (_, lane) => {
      const { level, state } = packed(lane, [0, 0, LEAVE]);
      const end = after(level, state, seconds(120));
      expect(end.state.npcs).toEqual([]);
      expect(end.overlaps).toEqual([]);
    },
    30_000,
  );
});

describe("the player standing in the inner lane of a ring to leave", () => {
  it.each([0, metres(0.5), metres(3)])(
    "is not waited for by a vehicle that stays in the outer lane, %i from the line",
    (back) => {
      const length = segmentOf(ring, ARC).length;
      const start = startInLane(
        { ...ring, start: { ...ring.start, segmentId: ARC } },
        { lane: INNER, pos: length - back },
      );
      const car = { ...start.car, exit: LEAVE };
      const { level, state } = withNpcs(ring, { ...start, car }, [
        {
          segmentId: ARC,
          lane: OUTER,
          pos: length - metres(12),
          kmh: 20,
          exits: ROUND,
        },
      ]);
      let now = state;
      let slowest = kmh(20);
      for (let n = 0; n < seconds(6); n++) {
        now = { ...step(level, now, []), status: "running" };
        slowest = Math.min(slowest, now.npcs[0]?.speed ?? 0);
      }
      expect(now.npcs[0]?.place).toMatchObject({ kind: "segment" });
      expect(now.npcs[0]?.place.id).not.toBe(ARC);
      expect(slowest).toBeGreaterThan(kmh(10));
      expect(now.car.place).toMatchObject({ id: ARC, lane: INNER });
    },
  );
});
