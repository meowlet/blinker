import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import { overlapping } from "./collision";
import type { Level, TrafficSpawn } from "./level";
import { initialState } from "./run-state";
import { step } from "./step";
import { kmh, metres, seconds } from "./units";

const ARMS = [0, 3, 5, 7];
const SPEEDS = [20, 30, 40, 50, 60];
const EVERY = 600;
const WAVES = 8;
const HEAVY = 4;
const DRAINED_BY = seconds(400);
const HEAVY_DRAINED_BY = seconds(600);

export function crowded(
  first: number,
  innerLeaves: boolean,
  heavyArm = false,
): Level {
  let seed = first;
  const pick = (below: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 256) % below;
  };
  const traffic: TrafficSpawn[] = [];
  for (let wave = 0; wave < WAVES; wave++)
    ARMS.forEach((segmentId, arm) => {
      const sets = heavyArm && arm === 0 ? HEAVY : 1;
      for (let set = 0; set < sets; set++)
        for (const lane of [0, 1]) {
          const mkmh = kmh(SPEEDS[pick(SPEEDS.length)] ?? 20);
          const round = Array.from({ length: pick(4) }, () => 0);
          const leaving = lane === 0 ? [0, ...round, 1] : [0, ...round, 0, 1];
          const staying = lane === 0 ? [0, ...round] : [0, ...round, 1];
          traffic.push({
            kind: "car",
            tick: wave * EVERY + arm * 7 + lane * 3 + set * 11,
            segmentId,
            lane,
            pos: metres(5),
            mkmh,
            exits: innerLeaves ? leaving : staying,
          });
        }
    });
  return { ...buildLevel(roundabout()), traffic };
}

type Crowd = {
  left: number;
  longestOnRing: number;
  longestFrozen: number;
  overlaps: string[];
};

function emptied(level: Level, by: number): Crowd {
  const still = new Map<number, number>();
  const overlaps: string[] = [];
  let left = 0;
  let frozen = 0;
  let longestOnRing = 0;
  let longestFrozen = 0;
  let state = initialState(level);
  const onRing = (npc: (typeof state.npcs)[number]) =>
    npc.place.kind === "connector" ||
    level.segments[npc.place.id]?.ring === true;
  for (let n = 0; n < by && left < level.traffic.length; n++) {
    const { tick } = state;
    const before = new Set(state.npcs.map((npc) => npc.spawn));
    state = { ...step(level, state, []), status: "running" };
    for (const npc of state.npcs) before.delete(npc.spawn);
    left += before.size;
    state.npcs.forEach((npc, index) => {
      const stood =
        npc.speed > 0 || !onRing(npc) ? 0 : (still.get(npc.spawn) ?? 0) + 1;
      still.set(npc.spawn, stood);
      longestOnRing = Math.max(longestOnRing, stood);
      for (const other of state.npcs.slice(index + 1))
        if (overlapping(level, npc, other))
          overlaps.push(`${tick}: ${npc.spawn} and ${other.spawn}`);
    });
    const moving = state.npcs.some((npc) => npc.speed > 0);
    frozen = state.npcs.length > 0 && !moving ? frozen + 1 : 0;
    longestFrozen = Math.max(longestFrozen, frozen);
  }
  return { left, longestOnRing, longestFrozen, overlaps };
}

export function describeDenseRing(
  seeds: readonly number[],
  heavyArm = false,
): void {
  const by = heavyArm ? HEAVY_DRAINED_BY : DRAINED_BY;
  const fed = heavyArm ? "one arm fed four times as much" : "each arm alike";
  describe(`a roundabout fed faster than it empties, ${fed}, the inner lane leaving across an outer lane that stays`, () => {
    it.each(seeds)(
      `lets every vehicle of feed %i out within ${by / seconds(1)} seconds, none standing on the ring for 30 seconds`,
      { timeout: 60_000 },
      (seed) => {
        const level = crowded(seed, true, heavyArm);
        const crowd = emptied(level, by);
        expect(crowd.left).toBe(level.traffic.length);
        expect(crowd.longestOnRing).toBeGreaterThan(0);
        expect(crowd.longestOnRing).toBeLessThan(seconds(30));
        expect(crowd.longestFrozen).toBeLessThan(seconds(30));
        expect(crowd.overlaps).toEqual([]);
      },
    );
  });
}
