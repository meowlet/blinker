import { hudOf, type Hud } from "@/game/hud";
import { LANES_CLEAR, type LaneWarning } from "@/game/lane-clear";
import { buildLevel } from "@/game/levels/build/build";
import { straightRoad } from "@/game/levels/src/fixtures";
import type { TurnHint } from "@/game/next-turn";
import type { Car, RunState } from "@/game/sim/run-state";
import type { RunResult } from "@/game/sim/score";
import { startInLane } from "@/game/sim/testing";
import type { PenaltyCode } from "@/game/sim/tuning";
import { kmh } from "@/game/sim/units";

import type { BedLevels, Cue, CueId, SoundOutput } from "./cues";
import { createSoundDirector, type SoundDirector } from "./sound-director";

export const level = buildLevel(straightRoad({ lanes: 3 }));
export const base = startInLane(level, { lane: 1, speed: kmh(45) });
export const BUSY: LaneWarning = { left: false, right: true };
export const CROSSING = { to: 2, ticksLeft: 60, solidCrossed: false };

export type Call =
  | ["play", CueId, number]
  | ["beds", number, number]
  | ["duck", number]
  | ["held", boolean]
  | ["muted", boolean]
  | ["stopAll"]
  | ["destroy"];

export function rig(): {
  calls: Call[];
  director: SoundDirector;
  played: () => CueId[];
} {
  const calls: Call[] = [];
  const output: SoundOutput = {
    play: (cue: Cue) => calls.push(["play", cue.id, cue.delayMs]),
    setBeds: (beds: BedLevels) => calls.push(["beds", beds.road, beds.brake]),
    duck: (ms) => calls.push(["duck", ms]),
    setWorldHeld: (held) => calls.push(["held", held]),
    setMuted: (muted) => calls.push(["muted", muted]),
    stopAll: () => calls.push(["stopAll"]),
    destroy: () => calls.push(["destroy"]),
  };
  return {
    calls,
    director: createSoundDirector(output),
    played: () =>
      calls.flatMap((call) => (call[0] === "play" ? [call[1]] : [])),
  };
}

export function at(
  tick: number,
  car: Partial<Car> = {},
  codes: PenaltyCode[] = [],
) {
  const state: RunState = {
    ...base,
    tick,
    car: { ...base.car, ...car },
    penalties: codes.map((code) => ({ code, tick })),
  };
  return { state, laneBusy: LANES_CLEAR };
}

export function fine(
  director: SoundDirector,
  tick: number,
  ...codes: PenaltyCode[]
) {
  director.tick(at(tick), at(tick + 1, {}, codes));
}

export function speedUp(director: SoundDirector, tick: number): void {
  director.tick(at(tick), at(tick + 1, { speedingTicks: 1 }));
}

export function hud(turn: Partial<TurnHint> | null): Hud {
  const shown = hudOf(level, base);
  if (turn === null) return { ...shown, turn: null };
  return {
    ...shown,
    turn: {
      turn: "left",
      exit: null,
      ordinal: null,
      metres: 0,
      onRoute: true,
      press: null,
      rejoin: false,
      ...turn,
    },
  };
}

export function result(
  status: RunResult["status"],
  stars: RunResult["stars"] = 0,
) {
  return {
    status,
    stars,
    ticks: 0,
    timeMs: 0,
    penaltyMs: 0,
    bonusMs: 0,
    totalMs: 0,
  };
}
