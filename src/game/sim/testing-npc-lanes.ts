import { overlapping } from "./collision";
import type { Level } from "./level";
import type { RunState } from "./run-state";
import { step } from "./step";
import { toEvents, type ScriptEntry } from "./testing";

export type Watched = {
  state: RunState;
  signalled: Map<number, number>;
  began: Map<number, number>;
  arrived: Map<number, number>;
  overlaps: string[];
  hardestBrake: number;
  changes: number;
};

export function watchLanes(
  level: Level,
  from: RunState,
  ticks: number,
  script: readonly ScriptEntry[] = [],
): Watched {
  const events = toEvents(script);
  const signalled = new Map<number, number>();
  const began = new Map<number, number>();
  const arrived = new Map<number, number>();
  const overlaps: string[] = [];
  let hardestBrake = 0;
  let changes = 0;
  let state = from;
  for (let n = 1; n <= ticks && state.status === "running"; n++) {
    const before = state;
    const { tick } = state;
    state = step(
      level,
      state,
      events.filter((event) => event.tick === tick),
    );
    state.npcs.forEach((npc, index) => {
      const was = before.npcs.find((other) => other.spawn === npc.spawn);
      if (!was) return;
      hardestBrake = Math.max(hardestBrake, was.speed - npc.speed);
      const first = (log: Map<number, number>) =>
        log.has(npc.spawn) || log.set(npc.spawn, n);
      if (npc.laneIntent && !was.laneIntent) first(signalled);
      if (npc.laneChange && !was.laneChange) first(began);
      if (npc.laneChange && !was.laneChange) changes += 1;
      if (was.laneChange && !npc.laneChange) first(arrived);
      for (const other of state.npcs.slice(index + 1))
        if (overlapping(level, npc, other))
          overlaps.push(`${state.tick}: ${npc.spawn} and ${other.spawn}`);
    });
  }
  return {
    state,
    signalled,
    began,
    arrived,
    overlaps,
    hardestBrake,
    changes,
  };
}

export function laneOf(state: RunState, spawn: number): number | null {
  const npc = state.npcs.find((other) => other.spawn === spawn);
  return npc?.place.kind === "segment" ? npc.place.lane : null;
}

function routeOf(level: Level, spawn: number): number[] {
  const planned = level.traffic[spawn];
  if (!planned) return [];
  const route = [planned.segmentId];
  for (const exit of planned.exits) {
    const from = route[route.length - 1] ?? -1;
    const junction = level.junctions[level.segments[from]?.to ?? -1];
    const to = junction?.exits.find((entry) => entry.from === from)?.to[exit];
    if (to === undefined) break;
    route.push(to);
  }
  return route;
}

export function strays(level: Level, state: RunState): string[] {
  return state.npcs.flatMap((npc) => {
    if (npc.place.kind !== "segment") return [];
    const planned = routeOf(level, npc.spawn)[npc.exitIndex];
    return planned === npc.place.id
      ? []
      : [`${state.tick}: ${npc.spawn} on ${npc.place.id}, not ${planned}`];
  });
}
