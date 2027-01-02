export const TICKS_PER_SECOND = 60;
export const MKMH_PER_KMH = 1000;
export const POS_PER_METRE = 216_000;

export function kmh(value: number): number {
  return Math.round(value * MKMH_PER_KMH);
}

export function metres(value: number): number {
  return Math.round(value * POS_PER_METRE);
}

export function seconds(value: number): number {
  return Math.round(value * TICKS_PER_SECOND);
}

export function brakeDistance(speed: number, decel: number): number {
  return Math.floor((speed * speed) / (2 * decel));
}

export function speedToStopWithin(distance: number, decel: number): number {
  if (distance <= 0) return 0;
  return Math.floor(Math.sqrt(2 * decel * distance));
}
