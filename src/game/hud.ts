import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Level,
} from "@/game/sim/level";
import { limitAt } from "@/game/sim/rules";
import type { Car, RunState } from "@/game/sim/run-state";
import { LANES_CLEAR, type LaneWarning } from "@/game/lane-clear";
import { lampLit } from "@/game/signal-blink";
import {
  nextTurn,
  sameTurnHint,
  turnHint,
  type TurnHint,
} from "@/game/next-turn";
import {
  BONUS_SECONDS,
  PENALTY_SECONDS,
  type BonusCode,
  type PenaltyCode,
} from "@/game/sim/tuning";
import { MKMH_PER_KMH, TICKS_PER_SECOND } from "@/game/sim/units";

export type Hud = {
  kmh: number;
  limitKmh: number;
  seconds: number;
  penaltySeconds: number;
  penaltyCount: number;
  lastPenalty: PenaltyCode | null;
  bonusSeconds: number;
  bonusCount: number;
  lastBonus: BonusCode | null;
  signal: Car["signal"];
  signalLit: boolean;
  turn: TurnHint | null;
  laneBusy: LaneWarning;
};

export function secondsOf<Code extends string>(
  entries: readonly { code: Code }[],
  seconds: Record<Code, number>,
): number {
  let total = 0;
  for (const { code } of entries) total += seconds[code];
  return total;
}

function limitMkmh(level: Level, { place }: Car): number {
  if (place.kind === "segment")
    return limitAt(segmentOf(level, place.id), place.pos);
  const connector = connectorOf(junctionOf(level, place.junctionId), place.id);
  return limitAt(segmentOf(level, connector.to), 0);
}

export function hudOf(
  level: Level,
  state: RunState,
  ringEntry?: number,
  laneBusy: LaneWarning = LANES_CLEAR,
): Hud {
  return {
    kmh: Math.round(state.car.speed / MKMH_PER_KMH),
    limitKmh: Math.round(limitMkmh(level, state.car) / MKMH_PER_KMH),
    seconds: Math.floor(state.tick / TICKS_PER_SECOND),
    penaltySeconds: secondsOf(state.penalties, PENALTY_SECONDS),
    penaltyCount: state.penalties.length,
    lastPenalty: state.penalties.at(-1)?.code ?? null,
    bonusSeconds: secondsOf(state.bonuses, BONUS_SECONDS),
    bonusCount: state.bonuses.length,
    lastBonus: state.bonuses.at(-1)?.code ?? null,
    signal: state.car.signal,
    signalLit: lampLit(state.car),
    turn: turnHint(nextTurn(level, level.guide, state.car, ringEntry)),
    laneBusy,
  };
}

export function sameHud(a: Hud, b: Hud): boolean {
  return (
    a.kmh === b.kmh &&
    a.limitKmh === b.limitKmh &&
    a.seconds === b.seconds &&
    a.penaltySeconds === b.penaltySeconds &&
    a.penaltyCount === b.penaltyCount &&
    a.lastPenalty === b.lastPenalty &&
    a.bonusSeconds === b.bonusSeconds &&
    a.bonusCount === b.bonusCount &&
    a.lastBonus === b.lastBonus &&
    a.signal === b.signal &&
    a.signalLit === b.signalLit &&
    sameTurnHint(a.turn, b.turn) &&
    a.laneBusy.left === b.laneBusy.left &&
    a.laneBusy.right === b.laneBusy.right
  );
}
