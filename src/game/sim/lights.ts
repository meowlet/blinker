import { segmentOf, type Junction, type Level } from "./level";
import type { Car } from "./run-state";
import { stopDistance } from "./speed";
import { YELLOW_REACTION_TICKS } from "./tuning";

export type Light = "green" | "yellow" | "red";

export function lightAt(
  junction: Junction,
  segmentId: number,
  tick: number,
): Light | null {
  const { lights } = junction;
  if (lights === null) return null;
  for (const phase of lights.phases) {
    if (phase.segmentId !== segmentId) continue;
    const cycle = phase.green + phase.yellow + phase.red;
    if (cycle <= 0) return null;
    const shifted = (tick - lights.offset - phase.offset) % cycle;
    const at = shifted < 0 ? shifted + cycle : shifted;
    if (at < phase.green) return "green";
    return at < phase.green + phase.yellow ? "yellow" : "red";
  }
  return null;
}

export function watchYellow<T extends Car>(
  level: Level,
  car: T,
  tick: number,
  cruise: number = car.speed,
): T {
  const { place } = car;
  const fastest = Math.max(car.speed, cruise);
  let could: boolean | null = null;
  if (place.kind === "segment") {
    const road = segmentOf(level, place.id);
    const junction = level.junctions[road.to];
    const light = junction ? lightAt(junction, place.id, tick) : null;
    if (light === "red") could = car.couldStopOnYellow;
    else if (light === "yellow")
      could =
        car.couldStopOnYellow ??
        stopDistance(fastest, level.grip) + fastest * YELLOW_REACTION_TICKS <=
          road.length - place.pos;
  }
  return could === car.couldStopOnYellow
    ? car
    : { ...car, couldStopOnYellow: could };
}
