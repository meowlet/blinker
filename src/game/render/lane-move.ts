import { segmentOf, type Level } from "@/game/sim/level";
import type { Car, LaneIntent, Place } from "@/game/sim/run-state";

import { laneOffsetM } from "./geometry";
import { laneChangeYaw } from "./vehicle-look";

type Moving = { place: Place; laneChange: Car["laneChange"] };
type Side = LaneIntent["side"];

export function laneMoveSide(level: Level, vehicle: Moving): Side | null {
  const { place, laneChange } = vehicle;
  if (laneChange === null || place.kind !== "segment") return null;
  const segment = segmentOf(level, place.id);
  return laneOffsetM(segment, laneChange.to) > laneOffsetM(segment, place.lane)
    ? "right"
    : "left";
}

export function laneMoveYaw(level: Level, vehicle: Moving): number {
  const side = laneMoveSide(level, vehicle);
  if (side === null || vehicle.laneChange === null) return 0;
  return laneChangeYaw(vehicle.laneChange.ticksLeft, side === "right");
}

export function laneSignal(
  level: Level,
  vehicle: Moving & { laneIntent: LaneIntent | null },
): Side | null {
  return laneMoveSide(level, vehicle) ?? vehicle.laneIntent?.side ?? null;
}
