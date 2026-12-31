import {
  COMMANDS,
  SIM_VERSION,
  type InputEvent,
  type Replay,
} from "./commands";
import type { Level } from "./level";
import { initialState, type RunState } from "./run-state";
import { TIMEOUT_PARS, step } from "./step";

export class ReplayError extends Error {}

export function encodeReplay(
  levelId: string,
  events: readonly InputEvent[],
): Replay {
  return {
    levelId,
    simVersion: SIM_VERSION,
    seed: 0,
    events: events.map(({ tick, command, kind }) => [
      tick,
      COMMANDS.indexOf(command),
      kind === "press" ? 1 : 0,
    ]),
  };
}

function isRow(row: unknown): row is Replay["events"][number] {
  if (!Array.isArray(row) || row.length !== 3) return false;
  const [tick, index, kind]: unknown[] = row;
  return (
    Number.isInteger(tick) &&
    Number.isInteger(index) &&
    (kind === 0 || kind === 1)
  );
}

export function readReplay(
  value: unknown,
  maxEvents = Number.POSITIVE_INFINITY,
): Replay {
  if (
    typeof value !== "object" ||
    value === null ||
    !("levelId" in value) ||
    !("simVersion" in value) ||
    !("seed" in value) ||
    !("events" in value)
  )
    throw new ReplayError("not a replay");
  const { levelId, simVersion, seed, events } = value;
  if (typeof levelId !== "string")
    throw new ReplayError("the level id is not text");
  if (typeof simVersion !== "number" || !Number.isInteger(simVersion))
    throw new ReplayError("the sim version is not a whole number");
  if (typeof seed !== "number" || !Number.isInteger(seed))
    throw new ReplayError("the seed is not a whole number");
  const rows: unknown = events;
  if (!Array.isArray(rows)) throw new ReplayError("events is not a list");
  if (rows.length > maxEvents)
    throw new ReplayError("more events than allowed");
  const list: unknown[] = rows;
  if (!list.every(isRow))
    throw new ReplayError("an event is not [tick, command, kind]");
  return { levelId, simVersion, seed, events: list };
}

function decode(row: unknown, notBefore: number): InputEvent {
  if (!Array.isArray(row) || row.length !== 3)
    throw new ReplayError("an event is not [tick, command, kind]");
  const [tick, index, kind]: unknown[] = row;
  if (typeof tick !== "number" || !Number.isInteger(tick) || tick < notBefore)
    throw new ReplayError("a tick is out of order or not a tick");
  const command =
    typeof index === "number" && Number.isInteger(index)
      ? COMMANDS[index]
      : undefined;
  if (command === undefined) throw new ReplayError("unknown command");
  if (kind !== 0 && kind !== 1) throw new ReplayError("unknown kind");
  return { tick, command, kind: kind === 1 ? "press" : "release" };
}

export function runReplay(
  level: Level,
  replay: Replay,
  watch?: (state: RunState) => void,
): RunState {
  if (replay.simVersion !== SIM_VERSION)
    throw new ReplayError(`replay of sim version ${replay.simVersion}`);
  if (replay.levelId !== level.id)
    throw new ReplayError(`replay of level ${replay.levelId}`);
  const limit = level.parTicks * TIMEOUT_PARS;
  const rows: unknown = replay.events;
  if (!Array.isArray(rows)) throw new ReplayError("events is not a list");
  if (rows.length > limit * COMMANDS.length * 2)
    throw new ReplayError("more events than a run can hold");
  const events: InputEvent[] = [];
  let notBefore = 0;
  for (let n = 0; n < rows.length; n++) {
    const row: unknown = rows[n];
    const event = decode(row, notBefore);
    notBefore = event.tick;
    events.push(event);
  }
  let state = initialState(level);
  let next = 0;
  while (state.status === "running") {
    if (state.tick >= limit)
      throw new ReplayError(`still running after ${limit} ticks`);
    const from = next;
    while (events[next]?.tick === state.tick) next++;
    state = step(level, state, events.slice(from, next));
    watch?.(state);
  }
  if (next < events.length) throw new ReplayError("events after the run ended");
  return state;
}
