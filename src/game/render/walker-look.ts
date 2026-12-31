import { crossingClock } from "@/game/sim/crossings";
import type { Crossing } from "@/game/sim/level";

const FADE_IN_TICKS = 25;
const FADE_OUT_TICKS = 30;

export function walkerLook(
  crossing: Crossing,
  tick: number,
): { part: number; alpha: number } {
  const { phase, at } = crossingClock(crossing, tick);
  if (phase === "waiting")
    return { part: 0, alpha: Math.min(1, at / FADE_IN_TICKS) };
  if (phase === "crossing") return { part: at / crossing.cross, alpha: 1 };
  return { part: 1, alpha: Math.max(0, 1 - at / FADE_OUT_TICKS) };
}
