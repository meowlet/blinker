import type { Level } from "./level";
import type { RunState } from "./run-state";
import { BONUS_SECONDS, PENALTY_SECONDS } from "./tuning";
import { TICKS_PER_SECOND } from "./units";

const MS_PER_SECOND = 1000;

export type RunResult = {
  status: RunState["status"];
  ticks: number;
  timeMs: number;
  penaltyMs: number;
  bonusMs: number;
  totalMs: number;
  stars: 0 | 1 | 2 | 3;
};

function starsOf(level: Level, state: RunState): RunResult["stars"] {
  if (state.status !== "delivered") return 0;
  if (state.tick > level.parTicks) return 1;
  return state.penalties.length === 0 ? 3 : 2;
}

export function scoreRun(level: Level, state: RunState): RunResult {
  const timeMs = Math.round((state.tick * MS_PER_SECOND) / TICKS_PER_SECOND);
  let penaltyMs = 0;
  for (const { code } of state.penalties)
    penaltyMs += PENALTY_SECONDS[code] * MS_PER_SECOND;
  let bonusMs = 0;
  for (const { code } of state.bonuses)
    bonusMs += BONUS_SECONDS[code] * MS_PER_SECOND;
  return {
    status: state.status,
    ticks: state.tick,
    timeMs,
    penaltyMs,
    bonusMs,
    totalMs: timeMs + penaltyMs - bonusMs,
    stars: starsOf(level, state),
  };
}
