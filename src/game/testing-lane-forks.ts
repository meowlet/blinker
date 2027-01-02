import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels";
import { overlapping } from "@/game/sim/collision";
import type { InputEvent } from "@/game/sim/commands";
import type { Level } from "@/game/sim/level";
import { laneExists } from "@/game/sim/lane-room";
import { laneBeside } from "@/game/sim/lane-wish";
import { onSolidLine, type Side } from "@/game/sim/rules";
import { initialState, type RunState } from "@/game/sim/run-state";
import { step } from "@/game/sim/step";
import { LAWFUL, pilot } from "@/game/sim/testing-pilot";
import { seconds } from "@/game/sim/units";

import { LANES_CLEAR, laneWarning } from "./lane-clear";

const town = loadLevel("test-town");
const UNDER_KMH = [0, 12, 25];
const SAMPLE_TICKS = 4;
const WATCH_TICKS = seconds(5);
const SOON_TICKS = seconds(1);
const SIDES: Side[] = ["left", "right"];

function shifted(bySeconds: number): Level {
  if (bySeconds === 0) return town;
  return {
    ...town,
    traffic: town.traffic.map((spawn) =>
      spawn.tick === 0
        ? spawn
        : { ...spawn, tick: Math.max(1, spawn.tick + seconds(bySeconds)) },
    ),
  };
}

function around(level: Level, state: RunState): RunState["npcs"] {
  const { place } = state.car;
  const road = level.segments[place.kind === "segment" ? place.id : -1];
  if (!road) return [];
  return state.npcs.filter(({ place: at }) =>
    at.kind === "connector"
      ? at.junctionId === road.from || at.junctionId === road.to
      : at.id === road.id || level.segments[at.id]?.to === road.from,
  );
}

function mayChange(level: Level, state: RunState, side: Side): boolean {
  const { place } = state.car;
  if (place.kind !== "segment") return false;
  const road = level.segments[place.id];
  const to = laneBeside(place.lane, side);
  if (!road || to < 0 || to >= road.lanes) return false;
  if (!laneExists(road, to, place.pos)) return false;
  return !onSolidLine(road, Math.max(place.lane, to), place.pos);
}

function changeLane(level: Level, state: RunState, side: Side): RunState {
  const command = side === "left" ? "laneLeft" : "laneRight";
  const events: InputEvent[] = [];
  for (const held of ["throttle", "brake"] as const)
    if (state.held.includes(held))
      events.push({ tick: state.tick, command: held, kind: "release" });
  events.push(
    { tick: state.tick, command, kind: "press" },
    { tick: state.tick, command, kind: "release" },
  );
  return step(level, state, events);
}

function hitFromBehind(
  level: Level,
  from: RunState,
  side: Side,
): string | null {
  const road = from.car.place.kind === "segment" ? from.car.place.id : -1;
  let now = changeLane(level, from, side);
  if (now.car.laneChange === null) return null;
  for (let n = 0; n < WATCH_TICKS && now.status === "running"; n++) {
    now = step(level, now, []);
    const { place } = now.car;
    if (place.kind !== "segment" || place.id !== road) return null;
  }
  if (now.status !== "crashed") return null;
  const faster = now.npcs.find(
    (npc) => overlapping(level, now.car, npc) && npc.speed > now.car.speed,
  );
  return faster ? `tick ${from.tick} to the ${side}, hit at ${now.tick}` : null;
}

function crashSoon(level: Level, from: RunState, side: Side): string | null {
  let now = changeLane(level, from, side);
  if (now.car.laneChange === null) return null;
  for (let n = 0; n < SOON_TICKS && now.status === "running"; n++)
    now = step(level, now, []);
  if (now.status !== "crashed") return null;
  return `tick ${from.tick} to the ${side}, crashed at ${now.tick}`;
}

type Fork = (level: Level, from: RunState, side: Side) => string | null;

function unwarnedHits(bySeconds: number, underKmh: number, anyCrash = false) {
  const level = shifted(bySeconds);
  const habits = { ...LAWFUL, overKmh: -underKmh };
  const fork: Fork = anyCrash ? crashSoon : hitFromBehind;
  const hits: string[] = [];
  let tried = 0;
  let warned = LANES_CLEAR;
  let state = initialState(level);
  while (state.status === "running") {
    warned = laneWarning(level, state, warned);
    const { car } = state;
    if (
      state.tick % SAMPLE_TICKS === 0 &&
      car.place.kind === "segment" &&
      car.laneChange === null &&
      car.speed > 0
    ) {
      const near = around(level, state);
      const worth = anyCrash
        ? near.length > 0
        : near.some((npc) => npc.speed > car.speed);
      if (worth)
        for (const side of SIDES) {
          if (warned[side] || !mayChange(level, state, side)) continue;
          tried += 1;
          const hit = fork(level, { ...state, npcs: near }, side);
          if (hit !== null) hits.push(hit);
        }
    }
    state = step(level, state, pilot(level, state, habits));
  }
  return { hits, tried, ended: state.status };
}

export function describeLaneForks(bySeconds: number): void {
  describe(`a lane change in the test town started while the arrow is not barred, traffic ${bySeconds} s later`, () => {
    it.each(UNDER_KMH)(
      "is never run into from behind at %i km/h under the limits",
      (underKmh) => {
        const { hits, tried } = unwarnedHits(bySeconds, underKmh);
        expect(tried).toBeGreaterThan(0);
        expect(hits).toEqual([]);
      },
      120_000,
    );

    it.each(UNDER_KMH)(
      "does not crash into anything within a second at %i km/h under the limits",
      (underKmh) => {
        const { hits, tried } = unwarnedHits(bySeconds, underKmh, true);
        expect(tried).toBeGreaterThan(0);
        expect(hits).toEqual([]);
      },
      120_000,
    );
  });
}
