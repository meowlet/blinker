import type { Command, InputEvent } from "./commands";
import { segmentOf, type Connector, type Level, type Segment } from "./level";
import { initialState, type Car, type Place, type RunState } from "./run-state";
import { step } from "./step";
import { kmh } from "./units";

export type ScriptEntry = [
  tick: number,
  command: Command,
  kind: InputEvent["kind"],
];

export function toEvents(script: readonly ScriptEntry[]): InputEvent[] {
  return script.map(([tick, command, kind]) => ({ tick, command, kind }));
}

export function hold(command: Command): ScriptEntry[] {
  return [[0, command, "press"]];
}

export function patchSegment(
  level: Level,
  id: number,
  patch: Partial<Segment>,
): Level {
  return {
    ...level,
    segments: level.segments.map((segment) =>
      segment.id === id ? { ...segment, ...patch } : segment,
    ),
  };
}

export function codesOf(state: RunState): string[] {
  return state.penalties.map((penalty) => penalty.code);
}

export function startInLane(
  level: Level,
  o: { lane?: number; speed?: number; pos?: number } = {},
): RunState {
  const state = initialState(level);
  const { place } = state.car;
  if (place.kind !== "segment") throw new Error("the car starts on a segment");
  return {
    ...state,
    car: {
      ...state.car,
      speed: o.speed ?? 0,
      place: { ...place, lane: o.lane ?? 0, pos: o.pos ?? place.pos },
    },
  };
}

export function drive(
  level: Level,
  script: readonly ScriptEntry[],
  ticks: number,
  from: RunState = startInLane(level),
): RunState {
  const events = toEvents(script);
  let state = from;
  for (let n = 0; n < ticks; n++) {
    const { tick } = state;
    state = step(
      level,
      state,
      events.filter((event) => event.tick === tick),
    );
  }
  return state;
}

export function bonusesOf(state: RunState): string[] {
  return state.bonuses.map((bonus) => bonus.code);
}

export function patchConnector(
  level: Level,
  junctionId: number,
  id: number,
  patch: Partial<Connector>,
): Level {
  return {
    ...level,
    junctions: level.junctions.map((junction) =>
      junction.id === junctionId
        ? {
            ...junction,
            connectors: junction.connectors.map((connector) =>
              connector.id === id ? { ...connector, ...patch } : connector,
            ),
          }
        : junction,
    ),
  };
}

export function nearEndOf(
  level: Level,
  segmentId: number,
  o: { lane?: number; back?: number; speed?: number } & Partial<Car> = {},
): RunState {
  const { lane = 0, back = 1, speed = 0, ...car } = o;
  const state = initialState(level);
  const pos = segmentOf(level, segmentId).length - back;
  return {
    ...state,
    car: {
      ...state.car,
      exit: null,
      ...car,
      speed,
      place: { kind: "segment", id: segmentId, lane, pos },
    },
  };
}

export function driveUntil(
  level: Level,
  from: RunState,
  done: (state: RunState) => boolean,
  script: readonly ScriptEntry[] = [],
  limit = 6000,
): RunState {
  let state = from;
  for (let n = 0; n < limit && !done(state); n++)
    state = drive(level, script, 1, state);
  if (!done(state)) throw new Error(`not reached within ${limit} ticks`);
  return state;
}

export function onSegment(state: RunState, id?: number): boolean {
  const { place } = state.car;
  return place.kind === "segment" && (id === undefined || place.id === id);
}

export type NpcSeed = {
  segmentId: number;
  pos: number;
  kmh: number;
  lane?: number;
  exits?: number[];
  speedKmh?: number;
  place?: Place;
  via?: number;
};

export function withNpcs(
  level: Level,
  state: RunState,
  seeds: readonly NpcSeed[],
): { level: Level; state: RunState } {
  return {
    level: {
      ...level,
      traffic: seeds.map((seed) => ({
        kind: "car",
        tick: -1,
        segmentId: seed.segmentId,
        lane: seed.lane ?? 0,
        pos: seed.pos,
        mkmh: kmh(seed.kmh),
        exits: seed.exits ?? [],
      })),
    },
    state: {
      ...state,
      npcs: seeds.map((seed, spawn) => ({
        place: seed.place ?? {
          kind: "segment",
          id: seed.segmentId,
          lane: seed.lane ?? 0,
          pos: seed.pos,
        },
        speed: kmh(seed.speedKmh ?? seed.kmh),
        via: seed.via ?? null,
        spawn,
        exitIndex: 0,
        couldStopOnYellow: null,
        laneChange: null,
        laneIntent: null,
        laneRest: 0,
      })),
    },
  };
}

export function npcOf(state: RunState, index = 0): RunState["npcs"][number] {
  const npc = state.npcs[index];
  if (!npc) throw new Error(`no vehicle ${index}`);
  return npc;
}

export type Entry = {
  on: Level;
  from: number;
  exit: number;
  speed?: number;
  tick?: number;
  npcs: NpcSeed[];
};

export function atLine(o: Entry): { level: Level; state: RunState } {
  const from = nearEndOf(o.on, o.from, {
    back: 1,
    speed: o.speed ?? kmh(20),
    exit: o.exit,
    signal: "left",
    signalTicks: 100,
  });
  return withNpcs(o.on, { ...from, tick: o.tick ?? 0 }, o.npcs);
}

export function enter(o: Entry): RunState {
  const { level, state } = atLine(o);
  const end = drive(level, [], 1, state);
  if (end.car.place.kind !== "connector")
    throw new Error("the car did not cross the line");
  return end;
}

export function coming(
  level: Level,
  segmentId: number,
  ticksAway: number,
  speedKmh: number,
  o: Partial<NpcSeed> = {},
): NpcSeed {
  const pos = segmentOf(level, segmentId).length - kmh(speedKmh) * ticksAway;
  return { segmentId, pos, kmh: speedKmh, ...o };
}
