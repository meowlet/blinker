import type { Command, InputEvent } from "./commands";
import type { Level, Segment } from "./level";
import { initialState, type RunState } from "./run-state";
import { step } from "./step";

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
