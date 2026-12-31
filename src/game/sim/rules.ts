import { segmentOf, type Level, type Segment } from "./level";
import type { Car } from "./run-state";
import { SPEEDING_MARGIN, SPEEDING_TICKS, type PenaltyCode } from "./tuning";

export function limitAt(segment: Segment, pos: number): number {
  let mkmh: number | null = null;
  for (const limit of segment.limits) {
    if (limit.from <= pos) mkmh = limit.mkmh;
  }
  if (mkmh === null)
    throw new Error(`segment ${segment.id} has no limit at ${pos}`);
  return mkmh;
}

function speedingTicks(level: Level, car: Car): number {
  const { place } = car;
  if (place.kind !== "segment") return car.speedingTicks;
  const limit = limitAt(segmentOf(level, place.id), place.pos);
  return car.speed > limit + SPEEDING_MARGIN ? car.speedingTicks + 1 : 0;
}

export function checkRules(
  level: Level,
  car: Car,
): { car: Car; codes: PenaltyCode[] } {
  const ticks = speedingTicks(level, car);
  if (ticks === car.speedingTicks) return { car, codes: [] };
  return {
    car: { ...car, speedingTicks: ticks },
    codes: ticks === SPEEDING_TICKS + 1 ? ["SPEEDING"] : [],
  };
}
