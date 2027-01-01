import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { mustYield } from "./gates";
import { junctionOf, segmentOf, connectorOf } from "./level";
import { lightAt } from "./lights";
import type { Npc, RunState } from "./run-state";
import { atLine, codesOf, drive, withNpcs, type NpcSeed } from "./testing";
import { watchLanes } from "./testing-npc-lanes";
import { initialState } from "./run-state";
import { YIELD_GAP_TICKS } from "./tuning";
import { kmh, metres, seconds } from "./units";

const cross = buildLevel(crossroads());
const SOUTH = 0;
const WEST_IN = 3;
const LEFT = 0;
const RIGHT = 1;
const STRAIGHT = 2;
const TURN_LEFT = 1;
const LEFT_TURN_CONNECTOR = 9;
const KMH = 50;
const { length } = segmentOf(cross, SOUTH);

function changing(npc: Npc, ticksLeft: number): Npc {
  return { ...npc, laneChange: { to: LEFT, ticksLeft, solidCrossed: false } };
}

function crossed(
  back: number,
  ticksLeft: number | null,
  npcKmh = KMH,
): RunState {
  const npcs: NpcSeed[] = [
    {
      segmentId: SOUTH,
      lane: RIGHT,
      pos: length - back,
      kmh: npcKmh,
      exits: [STRAIGHT],
    },
  ];
  const { level, state } = atLine({
    on: cross,
    from: WEST_IN,
    exit: TURN_LEFT,
    npcs,
  });
  const start =
    ticksLeft === null
      ? state
      : { ...state, npcs: state.npcs.map((npc) => changing(npc, ticksLeft)) };
  return drive(level, [], 1, start);
}

describe("a vehicle that changes lane before a junction", () => {
  it("starts at least 60 m back, so the player who is already crossing owes it nothing", () => {
    const end = crossed(metres(61), 60);
    expect(codesOf(end)).toEqual([]);
    expect(end.car.place.kind).not.toBe("segment");
    expect(end.status).toBe("running");
  });

  it("is more than the player's 2 second gap away at 90 km/h too", () => {
    expect(metres(61)).toBeGreaterThan(kmh(90) * YIELD_GAP_TICKS);
    expect(codesOf(crossed(metres(61), 60, 90))).toEqual([]);
    expect(codesOf(crossed(metres(40), null, 90))).toEqual([]);
    expect(codesOf(crossed(metres(40), 20, 90))).toEqual(["NO_YIELD"]);
  });

  it("is seen by a vehicle that waits to cross the lane it is moving into", () => {
    const junction = junctionOf(cross, 0);
    const turn = connectorOf(junction, LEFT_TURN_CONNECTOR);
    const body = {
      place: {
        kind: "segment" as const,
        id: SOUTH,
        lane: RIGHT,
        pos: length - kmh(KMH) * 90,
      },
      speed: kmh(KMH),
      exit: STRAIGHT,
    };
    const moving = {
      ...body,
      laneChange: { to: LEFT, ticksLeft: 30, solidCrossed: false },
    };
    const gap = YIELD_GAP_TICKS;
    expect(mustYield(cross, junction, turn, [body], -1, gap)).toBe(false);
    expect(mustYield(cross, junction, turn, [moving], -1, gap)).toBe(true);
  });
});

describe("a queue at a red light in two lanes", () => {
  const lit = buildLevel(crossroads({ lights: true }));
  const junction = junctionOf(lit, 0);
  const RED_FOR = seconds(8);

  function redFrom(): number {
    for (let tick = 0; tick < seconds(300); tick++) {
      const red = (at: number) => lightAt(junction, SOUTH, at) === "red";
      if (red(tick) && red(tick + RED_FOR) && !red(tick - 1)) return tick;
    }
    throw new Error("no red long enough");
  }

  it("keeps every vehicle in its lane", () => {
    const standing = [LEFT, RIGHT].flatMap((lane) =>
      [0, 1, 2, 3].map((k): NpcSeed => ({
        segmentId: SOUTH,
        lane,
        pos: length - metres(9.5) * k,
        kmh: KMH,
        speedKmh: 0,
        exits: [STRAIGHT],
      })),
    );
    const arriving = [LEFT, RIGHT].flatMap((lane) =>
      [100, 130, 160].map((backM): NpcSeed => ({
        segmentId: SOUTH,
        lane,
        pos: length - metres(backM + lane * 7),
        kmh: KMH - lane * 15,
        exits: [STRAIGHT],
      })),
    );
    const from = { ...initialState(lit), tick: redFrom() };
    const { level, state } = withNpcs(lit, from, [...standing, ...arriving]);
    const seen = watchLanes(level, state, RED_FOR);
    expect(seen.state.npcs).toHaveLength(14);
    expect(seen.changes).toBe(0);
    expect(seen.overlaps).toEqual([]);
  });
});
