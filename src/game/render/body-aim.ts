import { segmentOf, type Level } from "@/game/sim/level";
import type { Car, Vehicle } from "@/game/sim/run-state";

import {
  laneOffsetM,
  offsetRight,
  placePose,
  pointAt,
  shapeLengthM,
  type Point,
  type Pose,
} from "./geometry";
import { lengthM, posToM } from "./road-shapes";

export const AIM_BACK_M = 3;
const MIN_SPAN_M = 0.5;

type Aimed = Pick<Vehicle, "place" | "via"> & {
  laneChange?: Car["laneChange"];
};

function behind(
  level: Level,
  { place, via }: Aimed,
  nose: Pose,
  backM: number,
): Point | null {
  if (place.kind === "connector") {
    const connector = level.junctions[place.junctionId]?.connectors[place.id];
    if (!connector) return null;
    const atM = (place.pos / connector.length) * shapeLengthM(connector.shape);
    if (atM >= backM) return pointAt(connector.shape, atM - backM);
    const before = segmentOf(level, connector.from);
    return offsetRight(
      pointAt(before.shape, lengthM(before) - (backM - atM)),
      laneOffsetM(before, connector.fromLane),
    );
  }
  const segment = segmentOf(level, place.id);
  const atM = posToM(segment, place.pos);
  const centre = pointAt(segment.shape, atM);
  const aside =
    (nose.x - centre.x) * Math.sin(centre.heading) -
    (nose.y - centre.y) * Math.cos(centre.heading);
  if (atM >= backM)
    return offsetRight(pointAt(segment.shape, atM - backM), aside);
  const connector =
    via === null ? undefined : level.junctions[segment.from]?.connectors[via];
  if (connector?.to !== segment.id) return null;
  const left = shapeLengthM(connector.shape) - (backM - atM);
  if (left >= 0)
    return offsetRight(
      pointAt(connector.shape, left),
      aside - laneOffsetM(segment, connector.toLane),
    );
  const before = segmentOf(level, connector.from);
  return offsetRight(
    pointAt(before.shape, lengthM(before) + left),
    laneOffsetM(before, connector.fromLane),
  );
}

export function aimedPose(level: Level, vehicle: Aimed): Pose {
  const nose = placePose(level, vehicle.place, vehicle.laneChange ?? null);
  const rear = behind(level, vehicle, nose, AIM_BACK_M);
  if (!rear) return nose;
  const dx = nose.x - rear.x;
  const dy = nose.y - rear.y;
  if (Math.hypot(dx, dy) < MIN_SPAN_M) return nose;
  return { ...nose, heading: Math.atan2(dy, dx) };
}
