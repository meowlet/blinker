import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import {
  crossroads,
  roundabout,
  teeJunction,
} from "@/game/levels/src/fixtures";

import type { Level } from "./level";
import type { Place, RunState } from "./run-state";
import {
  atLine,
  codesOf,
  coming,
  drive,
  driveUntil,
  enter,
  nearEndOf,
  onSegment,
  withNpcs,
  type Entry,
  type NpcSeed,
  type ScriptEntry,
} from "./testing";
import { kmh, metres, seconds } from "./units";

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
const cross = buildLevel(crossroads());
const lit = buildLevel(crossroads({ lights: true }));

const STEM = 0;
const TEE_WEST_IN = 3;
const TEE_LEFT = 1;
const TEE_WEST_OUT = 2;
const RING_ENTRY = 0;
const RING_IN = 11;
const RING_ON = 8;
const SOUTH_IN = 0;
const WEST_IN = 3;
const NORTH_IN = 5;
const CROSS_UTURN = 0;
const CROSS_LEFT = 1;
const CROSS_WEST_OUT = 2;

describe("a car that turns across oncoming traffic", () => {
  const oncoming = (ticksAway: number) =>
    coming(cross, NORTH_IN, ticksAway, 50);

  it("gets NO_YIELD when it turns left in front of a vehicle 100 ticks away", () => {
    const end = enter({
      on: cross,
      from: SOUTH_IN,
      exit: CROSS_LEFT,
      npcs: [oncoming(100)],
    });
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
  });

  it("gets NO_YIELD when it makes a U-turn in front of one", () => {
    const end = enter({
      on: cross,
      from: SOUTH_IN,
      exit: CROSS_UTURN,
      speed: kmh(10),
      npcs: [oncoming(100)],
    });
    expect(codesOf(end)).toEqual(["NO_YIELD"]);
  });

  it("is not penalised when the vehicle is more than 120 ticks away", () => {
    for (const exit of [CROSS_LEFT, CROSS_UTURN])
      expect(
        codesOf(
          enter({
            on: cross,
            from: SOUTH_IN,
            exit,
            speed: kmh(10),
            npcs: [oncoming(121)],
          }),
        ),
      ).toEqual([]);
  });

  it("is not penalised when it drives straight on", () => {
    const end = nearEndOf(cross, SOUTH_IN, {
      back: 1,
      speed: kmh(20),
      exit: 2,
    });
    const { level, state } = withNpcs(cross, end, [oncoming(100)]);
    expect(codesOf(drive(level, [], 1, state))).toEqual([]);
  });
});

describe("a car that turns left on green", () => {
  const turn = (npcs: NpcSeed[]) =>
    enter({ on: lit, from: SOUTH_IN, exit: CROSS_LEFT, npcs });

  it("gets NO_YIELD for an oncoming vehicle that has green too", () => {
    expect(codesOf(turn([coming(lit, NORTH_IN, 100, 30)]))).toEqual([
      "NO_YIELD",
    ]);
  });

  it("is not penalised for a vehicle that rolls up to its red light", () => {
    expect(codesOf(turn([coming(lit, WEST_IN, 100, 30)]))).toEqual([]);
  });

  it("gets NO_YIELD for a vehicle still on the junction after its light turned red", () => {
    const place: Place = { kind: "connector", junctionId: 0, id: 10, pos: 5 };
    const npc = { segmentId: WEST_IN, pos: 0, kmh: 30, place };
    expect(codesOf(turn([npc]))).toEqual(["NO_YIELD"]);
  });
});

describe("a car that stops at the line, waits and then goes", () => {
  const GO = seconds(8);
  const script: ScriptEntry[] = [
    [GO, "throttle", "press"],
    [GO + seconds(2), "throttle", "release"],
  ];

  function waitThenGo(o: Entry, onto: number): RunState {
    const { level, state } = atLine({ ...o, speed: 0 });
    const waited = drive(level, script, GO, state);
    expect(waited.car.place).toEqual(state.car.place);
    return driveUntil(level, waited, (s) => onSegment(s, onto), script);
  }

  it("is not penalised and not hit at a give-way junction", () => {
    const npcs = [
      { segmentId: TEE_WEST_IN, pos: metres(216), kmh: 50, exits: [1] },
    ];
    const end = waitThenGo(
      { on: tee, from: STEM, exit: TEE_LEFT, npcs },
      TEE_WEST_OUT,
    );
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("is not penalised and not hit at the entry of a roundabout", () => {
    const npcs = [{ segmentId: RING_IN, pos: metres(3), kmh: 25, exits: [0] }];
    const end = waitThenGo(
      { on: ring, from: RING_ENTRY, exit: 0, npcs },
      RING_ON,
    );
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("is not penalised and not hit when it turns left after the oncoming vehicle has passed", () => {
    const npcs = [
      { segmentId: NORTH_IN, pos: metres(216), kmh: 50, exits: [2] },
    ];
    const end = waitThenGo(
      { on: cross, from: SOUTH_IN, exit: CROSS_LEFT, npcs },
      CROSS_WEST_OUT,
    );
    expect(end.penalties).toEqual([]);
    expect(end.status).toBe("running");
  });

  it("would have been penalised at each of them had it not waited", () => {
    const places: [Level, number, number, NpcSeed][] = [
      [tee, STEM, TEE_LEFT, coming(tee, TEE_WEST_IN, 100, 50)],
      [ring, RING_ENTRY, 0, coming(ring, RING_IN, 60, 10)],
      [cross, SOUTH_IN, CROSS_LEFT, coming(cross, NORTH_IN, 100, 50)],
    ];
    for (const [on, from, exit, npc] of places)
      expect(codesOf(enter({ on, from, exit, npcs: [npc] }))).toEqual([
        "NO_YIELD",
      ]);
  });
});
