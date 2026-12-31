import { segmentOf, type Level, type Segment } from "./level";
import type { Car } from "./run-state";

function kerbEnd(road: Segment, pos: number): number | null {
  let end: number | null = null;
  let reached = pos;
  let grew = true;
  while (grew) {
    grew = false;
    for (const kerb of road.kerb) {
      if (kerb.from > reached || kerb.to < reached) continue;
      if (end !== null && kerb.to <= end) continue;
      end = kerb.to;
      reached = kerb.to;
      grew = true;
    }
  }
  return end;
}

export function endOfLane(
  road: Segment,
  lane: number,
  pos: number,
): number | null {
  if (lane === road.lanes) return kerbEnd(road, pos);
  let nearest: number | null = null;
  for (const end of road.laneEnds) {
    if (end.lane !== lane || end.at < pos) continue;
    if (nearest === null || end.at < nearest) nearest = end.at;
  }
  return nearest;
}

export function laneExists(road: Segment, lane: number, pos: number): boolean {
  if (lane === -1) return !road.median && road.oppositeId !== null;
  if (lane === road.lanes) return kerbEnd(road, pos) !== null;
  return lane >= 0 && lane < road.lanes;
}

export function fitsLane(
  road: Segment,
  lane: number,
  pos: number,
  reach: number,
): boolean {
  if (!laneExists(road, lane, pos)) return false;
  if (lane === road.lanes) return (kerbEnd(road, pos) ?? pos) >= reach;
  return !road.laneEnds.some((end) => end.lane === lane && end.at < reach);
}

export function roomBeforeLaneEnd(
  level: Level,
  car: Pick<Car, "place" | "laneChange">,
  room: number,
): number {
  const { place, laneChange } = car;
  if (place.kind !== "segment") return room;
  const road = segmentOf(level, place.id);
  let nearest = room;
  for (const lane of [place.lane, laneChange?.to]) {
    if (lane === undefined) continue;
    const end = endOfLane(road, lane, place.pos);
    if (end !== null) nearest = Math.min(nearest, end - place.pos);
  }
  return nearest;
}
