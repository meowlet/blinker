import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { defaultExit } from "./exits";
import { segmentOf } from "./level";
import { initialState } from "./run-state";
import { step } from "./step";
import { toEvents, withNpcs, type NpcSeed } from "./testing";
import { metres } from "./units";

const lit = buildLevel(crossroads({ lights: true }));
const SOUTH_IN = 0;
const NORTH_IN = 5;
const LEFT = 1;
const LINE = segmentOf(lit, SOUTH_IN).length;
const FAR_LINE = segmentOf(lit, NORTH_IN).length;

function oncoming(lane: number, backM: number, kmh: number): NpcSeed {
  return {
    segmentId: NORTH_IN,
    lane,
    pos: FAR_LINE - metres(backM),
    kmh: 40,
    speedKmh: kmh,
    exits: [LEFT],
  };
}

function startsLate(lane: number, backM: number, wait: number, npc: NpcSeed) {
  const base = initialState(lit);
  const placed = withNpcs(
    lit,
    {
      ...base,
      car: {
        ...base.car,
        speed: 0,
        exit: defaultExit(lit, SOUTH_IN),
        place: {
          kind: "segment",
          id: SOUTH_IN,
          lane,
          pos: LINE - metres(backM),
        },
      },
    },
    [npc],
  );
  let { state } = placed;
  for (let n = 0; n < 700 && state.status === "running"; n++) {
    const events =
      n === wait ? toEvents([[state.tick, "throttle", "press"]]) : [];
    state = step(placed.level, state, events);
    const { place } = state.car;
    if (
      place.kind === "segment" &&
      place.id !== SOUTH_IN &&
      place.pos > metres(12)
    )
      break;
  }
  return state;
}

describe("a car that starts late from a green light", () => {
  const vehicles: [string, number, number][] = [
    ["standing at its line", 0, 0],
    ["standing 3 m back", 3, 0],
    ["rolling at 20 km/h from 15 m", 15, 20],
    ["rolling at 20 km/h from 30 m", 30, 20],
    ["rolling at 40 km/h from 30 m", 30, 40],
    ["rolling at 40 km/h from 50 m", 50, 40],
    ["rolling at 40 km/h from 70 m", 70, 40],
  ];

  it.each(vehicles)(
    "is never hit by an oncoming vehicle that turns left, %s",
    (_, backM, kmh) => {
      const crashes: string[] = [];
      let through = 0;
      for (const lane of [0, 1])
        for (const npcLane of [0, 1])
          for (const back of [0, 0.5, 1, 2, 3, 4, 5, 6])
            for (let wait = 0; wait <= 120; wait += 8) {
              const end = startsLate(
                lane,
                back,
                wait,
                oncoming(npcLane, backM, kmh),
              );
              if (end.status === "crashed")
                crashes.push(`lane ${lane}/${npcLane}, ${back} m, ${wait}`);
              else if (end.car.place.kind === "segment") through++;
            }
      expect(crashes).toEqual([]);
      expect(through).toBe(2 * 2 * 8 * 16);
    },
  );
});

describe("two vehicles that face each other at a green light", () => {
  it("both get through, the one that goes straight first", () => {
    const placed = withNpcs(lit, initialState(lit), [
      { ...oncoming(0, 0, 0) },
      {
        segmentId: SOUTH_IN,
        pos: LINE,
        kmh: 40,
        speedKmh: 0,
        exits: [defaultExit(lit, SOUTH_IN) ?? 2],
      },
    ]);
    let { state } = placed;
    const entered: number[] = [];
    for (let n = 0; n < 420; n++) {
      const before = state;
      state = step(placed.level, state, []);
      state.npcs.forEach((npc) => {
        const was = before.npcs.find((other) => other.spawn === npc.spawn);
        if (was?.place.kind === "segment" && npc.place.kind === "connector")
          entered.push(npc.spawn);
      });
    }
    expect(entered).toEqual([1, 0]);
  });
});
