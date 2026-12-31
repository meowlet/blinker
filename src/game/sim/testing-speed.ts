import { frontOn } from "./collision";
import { crossingPhase } from "./crossings";
import { segmentOf, type Level } from "./level";
import { limitAt } from "./rules";
import type { Car, Place, RunState } from "./run-state";
import { CAR_LENGTH, FOLLOW_GAP } from "./tuning";
import { kmh, metres } from "./units";

export type OnSegment = Extract<Place, { kind: "segment" }>;

export const MARGIN = metres(1);
const EASE = 150;
const WALK_SAMPLE = 15;

export function ease(distance: number, end: number): number {
  if (distance <= 0) return end;
  return Math.floor(Math.sqrt(end * end + 2 * EASE * distance));
}

export function safe(level: Level, bend: { safeMkmh: number }): number {
  return Math.floor((bend.safeMkmh * level.grip) / 1000);
}

export function follow(level: Level, state: RunState, at: Place): number {
  let cap = kmh(200);
  for (const npc of state.npcs) {
    const front = frontOn(level, at, npc);
    if (front === null || front < at.pos) continue;
    const gap = front - CAR_LENGTH - FOLLOW_GAP - at.pos;
    cap = Math.min(cap, gap <= 0 ? 0 : ease(gap, npc.speed));
  }
  return cap;
}

export function walkersBy(
  level: Level,
  place: OnSegment,
  car: Car,
  tick: number,
) {
  let cap = kmh(200);
  for (const crossing of level.crossings) {
    if (crossing.segmentId !== place.id || crossing.from < place.pos) continue;
    const away = crossing.from - place.pos;
    const eta = Math.ceil(away / Math.max(car.speed, kmh(10))) + 90;
    let busy = false;
    for (let ahead = 0; ahead <= eta; ahead += WALK_SAMPLE)
      busy ||= crossingPhase(crossing, tick + ahead) !== "clear";
    if (busy) cap = Math.min(cap, ease(away - MARGIN, 0));
  }
  return cap;
}

export function entering(
  level: Level,
  segmentId: number,
  away: number,
  over: number,
  curveOver = 0,
): number {
  const onto = segmentOf(level, segmentId);
  let cap = ease(away, limitAt(onto, 0) + over);
  for (const curve of onto.curves)
    cap = Math.min(
      cap,
      ease(away + curve.from, safe(level, curve) + curveOver),
    );
  return cap;
}
