import type { VehicleKind } from "@/game/sim/level";

import type { Direction, LevelSource } from "../build/source";

export type Spawn = LevelSource["traffic"][number];

export type Flow = {
  kind?: VehicleKind;
  road: string;
  direction: Direction;
  lane: number;
  atM: number;
  kmh: number;
  exits: number[][];
  everyS: number;
  jitterS: number;
  fromS: number;
  untilS: number;
  seed: number;
};

export const MIN_HEADWAY_S = 3;

const STEPS_PER_SECOND = 10;

function nextState(state: number): number {
  return (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
}

export function flowSpawns(flow: Flow): Spawn[] {
  const { everyS, jitterS, fromS, untilS, exits } = flow;
  if (exits.length === 0) throw new Error("a flow needs at least one route");
  if (jitterS < 0 || everyS - 2 * jitterS < MIN_HEADWAY_S)
    throw new Error(
      `a flow every ${everyS} s with ${jitterS} s of jitter lets two vehicles come closer than ${MIN_HEADWAY_S} s`,
    );
  if (fromS - jitterS < 0 || untilS < fromS)
    throw new Error(
      "a flow cannot start before the run or end before it starts",
    );
  const count = Math.floor((untilS - fromS) / everyS) + 1;
  const span = 2 * Math.round(jitterS * STEPS_PER_SECOND) + 1;
  let state = flow.seed >>> 0;
  return Array.from({ length: count }, (_, n) => {
    state = nextState(state);
    const shift = ((state >>> 8) % span) - (span - 1) / 2;
    const route = exits[n % exits.length] ?? [];
    return {
      ...(flow.kind ? { kind: flow.kind } : {}),
      atSecond: fromS + n * everyS + shift / STEPS_PER_SECOND,
      road: flow.road,
      direction: flow.direction,
      lane: flow.lane,
      atM: flow.atM,
      kmh: flow.kmh,
      exits: [...route],
    };
  });
}
