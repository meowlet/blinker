import { COMMANDS, type Command, type InputEvent } from "./commands";
import { roomBeforeLaneEnd, settleAtEnd, steerLanes } from "./lane-change";
import type { Level } from "./level";
import { advance, roomAhead } from "./path";
import { checkRules } from "./rules";
import type { RunState } from "./run-state";
import { capBeforeObstacle, controlSpeed } from "./speed";

export const TIMEOUT_PARS = 4;

function applyEvents(
  held: readonly Command[],
  events: readonly InputEvent[],
): { held: Command[]; presses: Command[] } {
  const down = new Set(held);
  const presses: Command[] = [];
  for (const { command, kind } of events) {
    if (kind === "release") down.delete(command);
    else if (!down.has(command)) {
      down.add(command);
      presses.push(command);
    }
  }
  return { held: COMMANDS.filter((command) => down.has(command)), presses };
}

export function step(
  level: Level,
  state: RunState,
  events: readonly InputEvent[],
): RunState {
  if (state.status !== "running") return state;
  const { held, presses } = applyEvents(state.held, events);
  const steered = steerLanes(level, state.car, presses);
  const control = controlSpeed(steered.car, held, level.grip);
  const room = roomBeforeLaneEnd(
    level,
    steered.car,
    roomAhead(level, steered.car.place),
  );
  const speed = capBeforeObstacle(control.speed, room, level.grip);
  const place = advance(level, steered.car.place, Math.min(speed, room));
  const judged = checkRules(
    level,
    settleAtEnd(level, {
      ...steered.car,
      place,
      speed,
      brakeTicks: control.brakeTicks,
    }),
  );
  const codes = [...steered.codes, ...judged.codes];
  const tick = state.tick + 1;
  return {
    ...state,
    tick,
    status: tick >= level.parTicks * TIMEOUT_PARS ? "timedOut" : "running",
    car: judged.car,
    held,
    penalties:
      codes.length > 0
        ? [
            ...state.penalties,
            ...codes.map((code) => ({ code, tick: state.tick })),
          ]
        : state.penalties,
  };
}
