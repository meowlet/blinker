import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { drive, npcOf, withNpcs } from "./testing";
import { AUTO_STOP_DECEL, BRAKE_MAX } from "./tuning";
import { kmh, metres, seconds, speedToStopWithin } from "./units";

const lit = buildLevel(crossroads({ lights: true }));
const SOUTH = 0;
const LINE = segmentOf(lit, SOUTH).length;
const YELLOW = seconds(8);
const RED = seconds(11);
const GREEN_AGAIN = seconds(22);

type Approach = { tick: number; backM: number; on?: Level; kmh?: number };

function approaching(o: Approach) {
  const placed = withNpcs(o.on ?? lit, initialState(o.on ?? lit), [
    {
      segmentId: SOUTH,
      pos: LINE - metres(o.backM),
      kmh: 50,
      speedKmh: o.kmh ?? 50,
      exits: [2],
    },
  ]);
  return { level: placed.level, state: { ...placed.state, tick: o.tick } };
}

function watch(o: Approach, until: number): RunState[] {
  const { level, state } = approaching(o);
  const states = [state];
  while ((states.at(-1)?.tick ?? until) < until)
    states.push(drive(level, [], 1, states.at(-1) ?? state));
  return states;
}

function toLineM(state: RunState): number {
  const { place } = npcOf(state);
  return place.kind === "segment" && place.id === SOUTH
    ? (LINE - place.pos) / metres(1)
    : -1;
}

function hardestBrake(states: RunState[]): number {
  let hardest = 0;
  states.forEach((state, n) => {
    const before = states[n - 1]?.npcs[0];
    const now = state.npcs[0];
    if (before && now) hardest = Math.max(hardest, before.speed - now.speed);
  });
  return hardest;
}

describe("a vehicle at a red light", () => {
  it("stands at the line while the light is red", () => {
    const end = watch({ tick: RED, backM: 60 }, RED + seconds(10)).at(-1);
    expect(end && npcOf(end)).toMatchObject({
      speed: 0,
      place: { kind: "segment", id: SOUTH, lane: 0, pos: LINE },
    });
  });

  it("slows down for the line no harder than a full brake", () => {
    const states = watch({ tick: RED, backM: 60 }, RED + seconds(10));
    expect(hardestBrake(states)).toBeLessThanOrEqual(BRAKE_MAX);
  });

  it("drives on when the light turns green", () => {
    const { level, state } = approaching({ tick: RED, backM: 60 });
    const waiting = drive(level, [], GREEN_AGAIN - RED, state);
    expect(npcOf(waiting).place.pos).toBe(LINE);
    const gone = drive(level, [], seconds(5), waiting);
    expect(npcOf(gone).place).not.toMatchObject({ kind: "segment", id: SOUTH });
  });

  it("drives through a green light without slowing", () => {
    const end = watch({ tick: 0, backM: 60 }, seconds(6)).at(-1);
    expect(end && npcOf(end).speed).toBe(kmh(50));
    expect(end && toLineM(end)).toBe(-1);
  });

  it("ignores a junction without lights", () => {
    const plain = buildLevel(crossroads());
    const end = watch({ tick: RED, backM: 60, on: plain }, RED + 360).at(-1);
    expect(end && npcOf(end).speed).toBe(kmh(50));
  });
});

describe("a vehicle that can stop when the light turns yellow", () => {
  const far = [36, 38, 40, 46, 50, 60];

  it("remembers that from the first yellow tick", () => {
    const [, first] = watch({ tick: YELLOW, backM: 36 }, YELLOW + 1);
    expect(first && npcOf(first).couldStopOnYellow).toBe(true);
  });

  it.each(far)("brakes during the yellow from %i m back", (backM) => {
    const states = watch({ tick: YELLOW, backM }, RED + seconds(6));
    const atRed = states.find((state) => state.tick === RED);
    expect(atRed && npcOf(atRed).speed).toBeLessThan(
      backM <= 40 ? kmh(30) : kmh(50),
    );
    expect(hardestBrake(states)).toBeLessThanOrEqual(BRAKE_MAX);
    for (const state of states) {
      const { speed } = npcOf(state);
      const room = toLineM(state) * metres(1) + speed;
      expect(speed).toBeLessThanOrEqual(
        speedToStopWithin(room, AUTO_STOP_DECEL),
      );
    }
    const end = states.at(-1);
    expect(end && npcOf(end)).toMatchObject({ speed: 0, place: { pos: LINE } });
  });

  it("stays out of the junction for the whole yellow", () => {
    const states = watch({ tick: YELLOW, backM: 36 }, RED);
    expect(states.every((state) => toLineM(state) >= 0)).toBe(true);
  });
});

describe("a vehicle that cannot stop when the light turns yellow", () => {
  const close: [number, number][] = [
    [1, 50],
    [6, 50],
    [12, 50],
    [18, 50],
    [24, 50],
    [30, 50],
    [34, 50],
    [8, 20],
    [3, 15],
  ];

  it.each(close)(
    "keeps its speed from %i m back at %i km/h and is over the line before the red",
    (backM, speed) => {
      const states = watch({ tick: YELLOW - 1, backM, kmh: speed }, RED);
      const [, , second] = states;
      expect(second && npcOf(second).couldStopOnYellow).toBe(false);
      for (const state of states)
        expect(npcOf(state).speed).toBeGreaterThanOrEqual(kmh(speed));
      const end = states.at(-1);
      expect(end && toLineM(end)).toBe(-1);
    },
  );

  it("forgets the yellow once it is in the junction", () => {
    const end = watch({ tick: YELLOW - 1, backM: 6 }, YELLOW + 60).at(-1);
    expect(end && npcOf(end)).toMatchObject({
      couldStopOnYellow: null,
      place: { kind: "connector" },
    });
  });
});
