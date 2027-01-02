import type { Body } from "./collision";
import type { Level } from "./level";
import { gapAhead } from "./npc-lanes";
import { initialState, type Place, type RunState } from "./run-state";
import { withNpcs, type NpcSeed } from "./testing";
import { moveTraffic } from "./traffic";

export type Looked = {
  self: number;
  at: Place;
  indexed: number;
  scanned: number;
  listed: boolean;
};

export function lookupsOf(
  level: Level,
  state: RunState,
  car: Body = state.car,
): { looked: Looked[]; after: RunState["npcs"] } {
  const looked: Looked[] = [];
  const { npcs } = moveTraffic(
    level,
    state,
    car,
    state.tick,
    (town, npc, at, others, self, among) =>
      looked.push({
        self,
        at,
        indexed: gapAhead(town, npc, at, others, self, among),
        scanned: gapAhead(town, npc, at, others, self),
        listed: among !== null,
      }),
  );
  return { looked, after: npcs };
}

export function differing(looked: readonly Looked[]): Looked[] {
  return looked.filter(({ indexed, scanned }) => indexed !== scanned);
}

export function on(id: number, pos: number, lane = 0): Place {
  return { kind: "segment", id, lane, pos };
}

export function inside(junctionId: number, id: number, pos: number): Place {
  return { kind: "connector", id, junctionId, pos };
}

export function standing(place: Place, o: Partial<NpcSeed> = {}): NpcSeed {
  return { segmentId: 0, pos: 0, kmh: 50, speedKmh: 0, place, ...o };
}

export function seen(
  level: Level,
  seeds: readonly NpcSeed[],
  from: RunState = initialState(level),
) {
  const set = withNpcs(level, from, seeds);
  const { looked, after } = lookupsOf(set.level, set.state);
  const first = (self: number, kind: Place["kind"], id: number): Looked => {
    const found = looked.find(
      (entry) =>
        entry.self === self && entry.at.kind === kind && entry.at.id === id,
    );
    if (!found)
      throw new Error(`vehicle ${self} did not look at ${kind} ${id}`);
    return found;
  };
  return { looked, after, first };
}
