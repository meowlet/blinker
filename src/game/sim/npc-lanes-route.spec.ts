import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { routeHolds } from "./npc-lanes";
import { initialState } from "./run-state";
import { patchConnector, withNpcs, type NpcSeed } from "./testing";
import { watchLanes } from "./testing-npc-lanes";
import { metres, seconds } from "./units";

const LEFT = 0;
const RIGHT = 1;
const AT = metres(100);
const BEHIND = metres(25);
const LONG = seconds(12);

describe("the rest of a route from the left lane", () => {
  const cross = buildLevel(crossroads());
  const SOUTH = 0;
  const RIGHT_TURN = 3;
  const barred = patchConnector(cross, 0, 3, { legal: false });

  it("holds while every exit left has a legal connector from that lane", () => {
    expect(routeHolds(cross, SOUTH, LEFT, [RIGHT_TURN, 0], 0)).toBe(true);
    expect(routeHolds(barred, SOUTH, LEFT, [RIGHT_TURN, 0], 0)).toBe(false);
    expect(routeHolds(barred, SOUTH, RIGHT, [RIGHT_TURN, 0], 0)).toBe(true);
    expect(routeHolds(barred, SOUTH, LEFT, [RIGHT_TURN, 0], 1)).toBe(true);
  });

  it("breaks at a later junction too", () => {
    const later = patchConnector(cross, 4, 0, { legal: false });
    expect(routeHolds(later, SOUTH, LEFT, [RIGHT_TURN, 0], 0)).toBe(false);
    expect(routeHolds(later, SOUTH, LEFT, [RIGHT_TURN], 0)).toBe(true);
  });

  it("keeps a held-up vehicle in its lane when the left lane has no legal connector for its route", () => {
    const seeds = (exits: number[]): NpcSeed[] => [
      { segmentId: SOUTH, lane: RIGHT, pos: AT, kmh: 50, speedKmh: 25, exits },
      { segmentId: SOUTH, lane: RIGHT, pos: AT + BEHIND, kmh: 25, exits },
    ];
    const held = (level: typeof cross, npcs: NpcSeed[]) =>
      withNpcs(level, initialState(level), npcs);
    const stays = held(barred, seeds([RIGHT_TURN]));
    expect(watchLanes(stays.level, stays.state, LONG).signalled.size).toBe(0);
    const goes = held(cross, seeds([RIGHT_TURN]));
    expect(watchLanes(goes.level, goes.state, LONG).began.get(0)).toBe(61);
  });
});
