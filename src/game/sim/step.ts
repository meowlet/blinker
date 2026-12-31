import { COMMANDS, type Command, type InputEvent } from "./commands";
import type { Level } from "./level";
import { advance, roomAhead } from "./path";
import { checkRules } from "./rules";
import type { RunState } from "./run-state";
import { capBeforeObstacle, controlSpeed } from "./speed";

export const TIMEOUT_PARS = 4;

function applyEvents(
  held: readonly Command[],
  events: readonly InputEvent[],
): Command[] {
  const down = new Set(held);
  for (const { command, kind } of events) {
    if (kind === "press") down.add(command);
    else down.delete(command);
  }
  return COMMANDS.filter((command) => down.has(command));
}

export function step(
  level: Level,
  state: RunState,
  events: readonly InputEvent[],
): RunState {
  if (state.status !== "running") return state;
  const held = applyEvents(state.held, events);
  const control = controlSpeed(state.car, held, level.grip);
  const speed = capBeforeObstacle(
    control.speed,
    roomAhead(level, state.car.place),
    level.grip,
  );
  const place = advance(level, state.car.place, speed);
  const judged = checkRules(level, {
    ...state.car,
    place,
    speed,
    brakeTicks: control.brakeTicks,
  });
  const tick = state.tick + 1;
  return {
    ...state,
    tick,
    status: tick >= level.parTicks * TIMEOUT_PARS ? "timedOut" : "running",
    car: judged.car,
    held,
    penalties:
      judged.codes.length > 0
        ? [
            ...state.penalties,
            ...judged.codes.map((code) => ({ code, tick: state.tick })),
          ]
        : state.penalties,
  };
}
