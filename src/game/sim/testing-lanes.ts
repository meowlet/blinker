import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";

import { segmentOf, type Level } from "./level";
import type { Car, RunState } from "./run-state";
import { drive, startInLane, type ScriptEntry } from "./testing";
import { kmh } from "./units";

export const two = buildLevel(straightRoad());
export const three = buildLevel(straightRoad({ lanes: 3 }));
export const ROAD = two.start.segmentId;
export const KERB_LANE = segmentOf(two, ROAD).lanes;
export const KERB = segmentOf(two, ROAD).kerb[1] ?? { from: 0, to: 0 };
export const SPEED = kmh(50);
export const SHOWN: Partial<Car> = { signal: "right", signalTicks: 100 };

export const right = (tick: number): ScriptEntry => [
  tick,
  "laneRight",
  "press",
];
export const left = (tick: number): ScriptEntry => [tick, "laneLeft", "press"];

export function from(
  on: Level,
  o: { lane: number; pos: number; speed?: number },
  car: Partial<Car> = SHOWN,
): RunState {
  const state = startInLane(on, { speed: SPEED, ...o });
  return { ...state, car: { ...state.car, ...car } };
}

export function laneOf(state: RunState): number {
  const { place } = state.car;
  if (place.kind !== "segment") throw new Error("the car left the segment");
  return place.lane;
}

export function beforeKerb(
  ticks: number,
  car?: Partial<Car>,
  on = two,
): RunState {
  return from(on, { lane: 1, pos: KERB.from - ticks * SPEED }, car);
}

export function everChanges(on: Level, script: ScriptEntry[], start: RunState) {
  let state = start;
  for (let n = 0; n < 200; n++) {
    state = drive(on, script, 1, state);
    if (state.car.laneChange !== null) return true;
  }
  return false;
}
