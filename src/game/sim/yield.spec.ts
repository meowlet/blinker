import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout, teeJunction } from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { Place, RunState } from "./run-state";
import { atLine, bonusesOf, codesOf, coming, drive, enter } from "./testing";
import { YIELD_GAP_TICKS } from "./tuning";
import { metres, seconds } from "./units";

function priorityTee(): Level {
  const source = teeJunction();
  const [centre, ...ends] = source.nodes;
  if (!centre) throw new Error("no centre");
  const node = { ...centre, control: "priority" as const };
  return buildLevel({
    ...source,
    nodes: [{ ...node, priorityRoad: ["west", "east"] }, ...ends],
  });
}

const tee = priorityTee();
const ring = buildLevel(roundabout());

const STEM = 0;
const TEE_WEST_IN = 3;
const TEE_LEFT = 1;
const TEE_WEST_OUT = 2;
const RING_ENTRY = 0;
const RING_IN = 11;

function enterRing(o: { npcOnRingTicksAway: number }): RunState {
  const npc = coming(ring, RING_IN, o.npcOnRingTicksAway, 10);
  return enter({ on: ring, from: RING_ENTRY, exit: 0, npcs: [npc] });
}

function enterMajorRoad(o: { npcTicksAway: number; extra?: number }): RunState {
  const npc = coming(tee, TEE_WEST_IN, o.npcTicksAway, 50);
  const npcs = [{ ...npc, pos: npc.pos - (o.extra ?? 0) }];
  return enter({ on: tee, from: STEM, exit: TEE_LEFT, npcs });
}

describe("a car that enters a roundabout", () => {
  it("gets NO_YIELD when a vehicle on the ring is 60 ticks away", () => {
    expect(codesOf(enterRing({ npcOnRingTicksAway: 60 }))).toEqual([
      "NO_YIELD",
    ]);
  });

  it("is not penalised when that vehicle is 300 ticks away", () => {
    const end = enterRing({ npcOnRingTicksAway: 300 });
    expect(codesOf(end)).toEqual([]);
    expect(bonusesOf(end)).toEqual(["ROUNDABOUT_SIGNAL"]);
  });

  it("is not penalised on an empty ring", () => {
    const end = enter({ on: ring, from: RING_ENTRY, exit: 0, npcs: [] });
    expect(codesOf(end)).toEqual([]);
  });
});

describe("a car that turns out of a minor road", () => {
  it("gets NO_YIELD when a vehicle on the priority road is 100 ticks away", () => {
    expect(codesOf(enterMajorRoad({ npcTicksAway: 100 }))).toEqual([
      "NO_YIELD",
    ]);
  });

  it("must leave a gap of more than 120 ticks, measured before the vehicle moves this tick", () => {
    expect(YIELD_GAP_TICKS).toBe(120);
    expect(codesOf(enterMajorRoad({ npcTicksAway: 119 }))).toEqual([
      "NO_YIELD",
    ]);
    expect(codesOf(enterMajorRoad({ npcTicksAway: 120 }))).toEqual([
      "NO_YIELD",
    ]);
    expect(codesOf(enterMajorRoad({ npcTicksAway: 120, extra: 1 }))).toEqual(
      [],
    );
    expect(codesOf(enterMajorRoad({ npcTicksAway: 121 }))).toEqual([]);
  });

  it("is not penalised for a vehicle that stands on the priority road", () => {
    const npc = { ...coming(tee, TEE_WEST_IN, 0, 50), speedKmh: 0 };
    const back = { ...npc, pos: npc.pos - metres(10) };
    for (const npcs of [[npc], [back]])
      expect(
        codesOf(enter({ on: tee, from: STEM, exit: TEE_LEFT, npcs })),
      ).toEqual([]);
  });

  it("gets NO_YIELD for a vehicle on a connector it gives way to, even a standing one", () => {
    const place: Place = { kind: "connector", junctionId: 0, id: 4, pos: 5 };
    const npc = { segmentId: TEE_WEST_IN, pos: 0, kmh: 50, speedKmh: 0, place };
    const end = enter({ on: tee, from: STEM, exit: TEE_LEFT, npcs: [npc] });
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
  });

  it("is not penalised for a vehicle that drives away on the priority road", () => {
    const npc = { segmentId: TEE_WEST_OUT, pos: metres(5), kmh: 50 };
    const end = enter({ on: tee, from: STEM, exit: TEE_LEFT, npcs: [npc] });
    expect(codesOf(end)).toEqual([]);
  });

  it("gets one NO_YIELD for one entry", () => {
    const npcs = [coming(tee, TEE_WEST_IN, 100, 50, { exits: [1] })];
    const { level, state } = atLine({
      on: tee,
      from: STEM,
      exit: TEE_LEFT,
      npcs,
    });
    let end = state;
    for (let n = 0; n < seconds(4) && end.status === "running"; n++)
      end = drive(level, [], 1, end);
    expect(codesOf(end).filter((code) => code === "NO_YIELD")).toHaveLength(1);
  });
});
