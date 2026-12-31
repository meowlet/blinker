import type { Car } from "@/game/sim/run-state";

export const BLINK_TICKS = 20;

export function blinkPhase(signalTicks: number): number {
  return Math.max(0, signalTicks) % (BLINK_TICKS * 2);
}

export function lampLit(car: Pick<Car, "signal" | "signalTicks">): boolean {
  return car.signal !== "off" && blinkPhase(car.signalTicks) < BLINK_TICKS;
}
