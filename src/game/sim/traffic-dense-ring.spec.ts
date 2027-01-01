import { describe, expect, it } from "vitest";

import { overlapping } from "./collision";
import { initialState } from "./run-state";
import { step } from "./step";
import { crowded, describeDenseRing } from "./testing-dense-ring";
import { BRAKE_MAX } from "./tuning";

const TICKS = 6000;

describe("a roundabout fed faster than it empties", () => {
  it(
    "has no vehicle lose more speed in a tick than a full brake takes, and none overlap",
    {
      timeout: 60_000,
    },
    () => {
      const level = crowded(4, false);
      const drops: string[] = [];
      const overlaps: string[] = [];
      let state = initialState(level);
      for (let n = 0; n < TICKS; n++) {
        const before = new Map(state.npcs.map((npc) => [npc.spawn, npc.speed]));
        const { tick } = state;
        state = { ...step(level, state, []), status: "running" };
        state.npcs.forEach((npc, index) => {
          const drop = (before.get(npc.spawn) ?? 0) - npc.speed;
          if (drop > BRAKE_MAX) drops.push(`${tick}: ${npc.spawn} by ${drop}`);
          for (const other of state.npcs.slice(index + 1))
            if (overlapping(level, npc, other))
              overlaps.push(`${tick}: ${npc.spawn} and ${other.spawn}`);
        });
      }
      expect(drops).toEqual([]);
      expect(overlaps).toEqual([]);
    },
  );
});

describeDenseRing([1, 2, 3]);
