import { COMMANDS, type Command, type InputEvent } from "./commands";
import { hitsTraffic } from "./collision";
import { judgeWalkers, watchCrossing } from "./crossings";
import { chooseExit } from "./exits";
import { delivers, kerbSpeed, judgeStanding } from "./kerb";
import { steerLanes } from "./lane-change";
import type { Level } from "./level";
import { watchYellow } from "./lights";
import { roomAhead, travel } from "./path";
import { allowedSpeed, checkRules, judgeCrossing } from "./rules";
import type { RunState } from "./run-state";
import {
  capBeforeObstacle,
  controlSpeed,
  cruiseTarget,
  stopDistance,
} from "./speed";
import { moveTraffic, withExits } from "./traffic";
import type { PenaltyCode } from "./tuning";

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
  const hardStop = presses.includes("emergencyBrake") && state.car.speed > 0;
  const watched = watchCrossing(
    level,
    watchYellow(
      level,
      state.car,
      state.tick,
      cruiseTarget(state.car.speed, allowedSpeed(level, state.car.place)),
    ),
    state.tick,
  );
  const chosen = chooseExit(level, watched, presses);
  const steered = steerLanes(level, chosen, presses);
  const control = controlSpeed(
    steered.car,
    held,
    level.grip,
    allowedSpeed(level, steered.car.place),
  );
  const allowed = kerbSpeed(level, steered.car, control.speed);
  const reach = Math.max(allowed, stopDistance(allowed, level.grip) + 1);
  const room = roomAhead(level, steered.car, reach);
  const speed = capBeforeObstacle(allowed, room, level.grip);
  const moved = travel(
    level,
    { ...steered.car, speed, brakeTicks: control.brakeTicks },
    Math.min(speed, room),
  );
  const others =
    moved.events.length > 0 ? withExits(level, state.npcs) : state.npcs;
  const crossed = moved.events.map((crossing) =>
    judgeCrossing(level, crossing, state.tick, others),
  );
  const { npcs, waiting } = moveTraffic(level, state, moved.car, state.tick);
  const ruled = checkRules(level, moved.car);
  const judged = judgeWalkers(level, state.car.place, ruled.car, state.tick);
  const stood = judgeStanding(level, judged.car);
  const crashed = judged.hit || hitsTraffic(level, stood.car, npcs);
  const codes: PenaltyCode[] = [
    ...(hardStop ? (["CARGO_EMERGENCY"] as const) : []),
    ...steered.codes,
    ...crossed.flatMap((outcome) => outcome.codes),
    ...ruled.codes,
    ...judged.codes,
    ...(stood.fined ? (["BAD_STOP"] as const) : []),
  ];
  const bonuses = crossed.flatMap((outcome) => outcome.bonuses);
  const tick = state.tick + 1;
  const timedOut = tick >= level.parTicks * TIMEOUT_PARS;
  return {
    ...state,
    tick,
    status: moved.voided
      ? "voided"
      : crashed
        ? "crashed"
        : delivers(level, stood.car)
          ? "delivered"
          : timedOut
            ? "timedOut"
            : "running",
    car: stood.car,
    npcs,
    waiting,
    held,
    penalties:
      codes.length > 0
        ? [
            ...state.penalties,
            ...codes.map((code) => ({ code, tick: state.tick })),
          ]
        : state.penalties,
    bonuses:
      bonuses.length > 0
        ? [
            ...state.bonuses,
            ...bonuses.map((code) => ({ code, tick: state.tick })),
          ]
        : state.bonuses,
  };
}
