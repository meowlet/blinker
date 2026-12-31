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

const STRIDE_M = 1.1;

export const WALKER_STYLES = ["a", "b", "c"] as const;
export const WALKER_FRAMES = [1, 2] as const;

export type WalkerStyle = (typeof WALKER_STYLES)[number];
export type WalkerFrame = (typeof WALKER_FRAMES)[number];

export function walkerStyle(crossing: number, walker: number): WalkerStyle {
  const index = (crossing * 2 + walker) % WALKER_STYLES.length;
  return WALKER_STYLES[index] ?? "a";
}

export function walkerFrame(walkedM: number): 0 | 1 {
  return Math.floor(Math.max(0, walkedM) / STRIDE_M) % 2 === 0 ? 0 : 1;
}

export function walkerAsset(
  style: WalkerStyle,
  frame: WalkerFrame,
): `walker-${WalkerStyle}-${WalkerFrame}` {
  return `walker-${style}-${frame}`;
}
