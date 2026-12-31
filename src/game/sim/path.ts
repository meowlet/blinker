import { segmentOf, type Level } from "./level";
import type { Place } from "./run-state";

export function roomAhead(level: Level, place: Place): number {
  if (place.kind === "connector") return 0;
  return segmentOf(level, place.id).length - place.pos;
}

export function advance(level: Level, place: Place, speed: number): Place {
  const distance = Math.min(speed, roomAhead(level, place));
  return distance > 0 ? { ...place, pos: place.pos + distance } : place;
}
