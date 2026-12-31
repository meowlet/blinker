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

function decode(row: readonly number[], notBefore: number): InputEvent {
  const [tick, index, kind, ...rest] = row;
  if (tick === undefined || index === undefined || rest.length > 0)
    throw new ReplayError("an event is not [tick, command, kind]");
  if (!Number.isInteger(tick) || tick < notBefore)
    throw new ReplayError(`tick ${tick} is out of order or not a tick`);
  const command = Number.isInteger(index) ? COMMANDS[index] : undefined;
  if (command === undefined) throw new ReplayError(`unknown command ${index}`);
  if (kind !== 0 && kind !== 1) throw new ReplayError(`unknown kind ${kind}`);
  return { tick, command, kind: kind === 1 ? "press" : "release" };
}

export function runReplay(level: Level, replay: Replay): RunState {
  if (replay.simVersion !== SIM_VERSION)
    throw new ReplayError(`replay of sim version ${replay.simVersion}`);
  if (replay.levelId !== level.id)
    throw new ReplayError(`replay of level ${replay.levelId}`);
  let notBefore = 0;
  const events = replay.events.map((row) => {
    const event = decode(row, notBefore);
    notBefore = event.tick;
    return event;
  });
  const limit = level.parTicks * TIMEOUT_PARS;
  let state = initialState(level);
  let next = 0;
  while (state.status === "running") {
    if (state.tick >= limit)
      throw new ReplayError(`still running after ${limit} ticks`);
    const from = next;
    while (events[next]?.tick === state.tick) next++;
    state = step(level, state, events.slice(from, next));
  }
  if (next < events.length) throw new ReplayError("events after the run ended");
  return state;
}
