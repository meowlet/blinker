import type { LaneWarning } from "@/game/lane-clear";
import type { TurnHint } from "@/game/next-turn";
import { lampLit } from "@/game/signal-blink";
import type { Side } from "@/game/sim/rules";
import type { Car, RunState } from "@/game/sim/run-state";
import type { RunResult } from "@/game/sim/score";
import {
  BRAKE_RAMP_TICKS,
  MAX_SPEED,
  PENALTY_SECONDS,
} from "@/game/sim/tuning";

import {
  CAUSE_FIRST_MS,
  STAR_FIRST_MS,
  STAR_STEP_MS,
  type BedLevels,
  type Cue,
  type CueId,
} from "./cues";

export type SoundView = { state: RunState; laneBusy: LaneWarning };

const SMALL_FINE_SECONDS = 3;
const MEDIUM_FINE_SECONDS = 10;
const SILENT: BedLevels = { road: 0, brake: 0 };
const LANE_KEY = { left: "laneLeft", right: "laneRight" } as const;
const STARS = ["star1", "star2", "star3"] as const;

function now(id: CueId): Cue {
  return { id, delayMs: 0 };
}

function fineOf(seconds: number): CueId {
  if (seconds <= SMALL_FINE_SECONDS) return "fineSmall";
  return seconds <= MEDIUM_FINE_SECONDS ? "fineMedium" : "fineLarge";
}

function fineCues(prev: RunState, next: RunState): Cue[] {
  const fresh = next.penalties.slice(prev.penalties.length);
  if (fresh.length === 0) return [];
  const cues: Cue[] = [];
  if (fresh.some(({ code }) => code === "CARGO_EMERGENCY"))
    cues.push(now("screech"));
  if (fresh.some(({ code }) => code === "CARGO_CURVE"))
    cues.push(now("cargoShift"));
  const worst = Math.max(...fresh.map(({ code }) => PENALTY_SECONDS[code]));
  cues.push({
    id: fineOf(worst),
    delayMs: cues.length > 0 ? CAUSE_FIRST_MS : 0,
  });
  return cues;
}

function heading(car: Car): Side | null {
  const { place, laneChange } = car;
  if (laneChange === null || place.kind !== "segment") return null;
  return laneChange.to < place.lane ? "left" : "right";
}

function asked(before: RunState, after: RunState, side: Side): boolean {
  const key = LANE_KEY[side];
  if (after.held.includes(key) && !before.held.includes(key)) return true;
  const wish = before.car.laneWish;
  if (after.car.laneWish?.side === side && wish?.side !== side) return true;
  const idle = wish === null && before.car.laneChange === null;
  return idle && heading(after.car) === side;
}

function barred(prev: SoundView, next: SoundView, side: Side): boolean {
  if (!next.laneBusy[side]) return false;
  const closed = !prev.laneBusy[side] && next.state.car.signal === side;
  return closed || asked(prev.state, next.state, side);
}

export function tickCues(prev: SoundView, next: SoundView): Cue[] {
  const before = prev.state;
  const after = next.state;
  if (before.status !== "running" || after.tick <= before.tick) return [];
  const cues: Cue[] = [];
  const lit = lampLit(after.car);
  if (lit !== lampLit(before.car))
    cues.push(now(lit ? "signalTick" : "signalTock"));
  if (before.car.laneChange === null && after.car.laneChange !== null)
    cues.push(now("laneStart"));
  if (barred(prev, next, "left") || barred(prev, next, "right"))
    cues.push(now("laneBarred"));
  if (before.car.speedingTicks === 0 && after.car.speedingTicks > 0)
    cues.push(now("overLimit"));
  cues.push(...fineCues(before, after));
  if (after.bonuses.length > before.bonuses.length) cues.push(now("bonus"));
  return cues;
}

function atTurn(hint: TurnHint | null): boolean {
  return hint !== null && hint.metres === 0;
}

export function turnCues(prev: TurnHint | null, next: TurnHint | null): Cue[] {
  if (next === null || !atTurn(next) || atTurn(prev)) return [];
  if (next.turn === "straight" && next.onRoute) return [];
  return [now(next.onRoute ? "turnNow" : "turnUnset")];
}

export function endCues(result: RunResult): Cue[] {
  if (result.status === "running") return [];
  if (result.status === "crashed") return [now("crash")];
  if (result.status !== "delivered") return [now("runFailed")];
  return [
    now("delivered"),
    ...STARS.slice(0, result.stars).map((id, index) => ({
      id,
      delayMs: STAR_FIRST_MS + STAR_STEP_MS * (index + 1),
    })),
  ];
}

export function bedLevels(state: RunState): BedLevels {
  const { speed, brakeTicks } = state.car;
  if (state.status !== "running" || speed <= 0) return SILENT;
  return {
    road: Math.min(1, speed / MAX_SPEED),
    brake: Math.min(brakeTicks, BRAKE_RAMP_TICKS) / BRAKE_RAMP_TICKS,
  };
}
