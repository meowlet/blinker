import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Level,
} from "@/game/sim/level";
import { limitAt } from "@/game/sim/rules";
import type { Car, RunState } from "@/game/sim/run-state";
import {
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
  bonusCount: number;
  lastBonus: BonusCode | null;
  signal: Car["signal"];
};

function limitMkmh(level: Level, { place }: Car): number {
  if (place.kind === "segment")
    return limitAt(segmentOf(level, place.id), place.pos);
  const connector = connectorOf(junctionOf(level, place.junctionId), place.id);
  return limitAt(segmentOf(level, connector.to), 0);
}

export function hudOf(level: Level, state: RunState): Hud {
  let penaltySeconds = 0;
  for (const { code } of state.penalties)
    penaltySeconds += PENALTY_SECONDS[code];
  return {
    kmh: Math.round(state.car.speed / MKMH_PER_KMH),
    limitKmh: Math.round(limitMkmh(level, state.car) / MKMH_PER_KMH),
    seconds: Math.floor(state.tick / TICKS_PER_SECOND),
    penaltySeconds,
    penaltyCount: state.penalties.length,
    lastPenalty: state.penalties.at(-1)?.code ?? null,
    bonusCount: state.bonuses.length,
    lastBonus: state.bonuses.at(-1)?.code ?? null,
    signal: state.car.signal,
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
    a.bonusCount === b.bonusCount &&
    a.lastBonus === b.lastBonus &&
    a.signal === b.signal
  );
}
