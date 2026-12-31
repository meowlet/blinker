import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { everyNumberIsInteger } from "@/game/levels/build/testing";
import {
  crossroads,
  roundabout,
  straightRoad,
  teeJunction,
} from "@/game/levels/src/fixtures";

import { COMMANDS, type Command, type InputEvent } from "./commands";
import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";
import { startInLane } from "./testing";

const TICKS = 6000;

function mashKeys(level: Level, seed: number, visited: Set<string>): RunState {
  let random = seed;
  const next = (below: number): number => {
    random = (random * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor(random / 65_536) % below;
  };
  let state =
    seed % 3 === 0
      ? initialState(level)
      : startInLane(level, { lane: seed % 2 });
  for (let tick = 0; tick < TICKS && state.status === "running"; tick++) {
    const events: InputEvent[] = [];
    const add = (command: Command, kind: InputEvent["kind"]) =>
      events.push({ tick, command, kind });
    if (next(8) === 0) {
      const command = COMMANDS[next(COMMANDS.length)] ?? "throttle";
      add(command, state.held.includes(command) ? "release" : "press");
      if (next(4) === 0) add(command, next(2) === 0 ? "release" : "press");
    }
    if (next(4) === 0) add("brake", "release");
    if (next(4) === 0) add("emergencyBrake", "release");
    if (next(4) === 0) add("throttle", "press");
    state = step(level, state, events);
    const { place } = state.car;
    const length =
      place.kind === "segment"
        ? segmentOf(level, place.id).length
        : connectorOf(junctionOf(level, place.junctionId), place.id).length;
    expect(place.pos).toBeGreaterThanOrEqual(0);
    expect(place.pos).toBeLessThanOrEqual(length);
    visited.add(`${place.kind} ${place.id}`);
  }
  return state;
}

describe("any sequence of key presses", { timeout: 30_000 }, () => {
  const levels = [crossroads(), teeJunction(), roundabout(), straightRoad()];
  const long = levels.map((source) => ({
    ...buildLevel(source),
    parTicks: TICKS,
  }));

  it.each(long.map((level) => [level.id, level] as const))(
    "runs on %s without an error, in whole numbers, the same way twice",
    (_id, level) => {
      const visited = new Set<string>();
      for (let seed = 1; seed <= 12; seed++) {
        const state = mashKeys(level, seed, visited);
        expect(everyNumberIsInteger(state)).toBe(true);
        expect(mashKeys(level, seed, visited)).toEqual(state);
      }
      expect(visited.size).toBeGreaterThan(2);
      expect([...visited].some((place) => place.startsWith("connector"))).toBe(
        true,
      );
    },
  );
});
