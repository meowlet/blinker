import { ASSET_IDS, type AssetId } from "@/game/assets/asset-ids";
import type { Junction, Level, Segment } from "@/game/sim/level";

import { LANE_WIDTH_M, type Point } from "./geometry";
import { WORLD_PER_M } from "./palette";
import { edgePoint, lengthM, outerEdgeM, posToM } from "./road-shapes";
import { givesWay } from "./sign-places";

const BESIDE_ROAD_M = 3.4;
const GOAL_SHARES = [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95];
const GOAL_CLEAR = 7 * WORLD_PER_M;

export type SignKind = "limit" | "noEntry" | "giveWay" | "noStopping";

export type SignSpot = Point & { kind: SignKind; mkmh: number };
export type LightSpot = Point & { junction: Junction; segmentId: number };

const SIGN_IDS: Record<Exclude<SignKind, "limit">, AssetId> = {
  noEntry: "sign-p-102",
  giveWay: "sign-w-208",
  noStopping: "sign-p-130",
};

function known(id: string): id is AssetId {
  return ASSET_IDS.some((asset) => asset === id);
}

export function signAsset({ kind, mkmh }: SignSpot): AssetId | null {
  if (kind !== "limit") return SIGN_IDS[kind];
  const id = `sign-p-127-${Math.round(mkmh / 1000)}`;
  return known(id) ? id : null;
}

function beside(segment: Segment, atM: number): Point {
  const pos = (atM / lengthM(segment)) * segment.length;
  const parked = segment.kerb.some((k) => k.from <= pos && pos <= k.to);
  return edgePoint(
    segment,
    atM,
    outerEdgeM(segment, atM) + (parked ? LANE_WIDTH_M : 0) + BESIDE_ROAD_M,
  );
}

export function signSpots(level: Level): SignSpot[] {
  const spots: SignSpot[] = [];
  for (const segment of level.segments) {
    const end = lengthM(segment);
    const add = (kind: SignKind, atM: number, mkmh = 0) =>
      spots.push({ ...beside(segment, atM), kind, mkmh });
    if (!segment.ring)
      for (const limit of segment.limits)
        add(
          "limit",
          Math.min(end, posToM(segment, limit.from) + 14),
          limit.mkmh,
        );
    if (segment.noEntry) add("noEntry", 5);
    if (givesWay(level, segment)) add("giveWay", end - 7);
    for (const kerb of segment.kerb)
      if (kerb.noStopping) add("noStopping", posToM(segment, kerb.from) + 5);
  }
  return spots;
}

export function lightSpots(level: Level): LightSpot[] {
  const spots: LightSpot[] = [];
  for (const junction of level.junctions)
    for (const phase of junction.lights?.phases ?? []) {
      const segment = level.segments[phase.segmentId];
      if (!segment) continue;
      const at = beside(segment, lengthM(segment) - 1.5);
      spots.push({ ...at, junction, segmentId: segment.id });
    }
  return spots;
}

export function goalSpot(level: Level): Point | null {
  const segment = level.segments[level.goal.segmentId];
  if (!segment) return null;
  const { from, to } = level.goal;
  const taken = [...signSpots(level), ...lightSpots(level)];
  const spots = GOAL_SHARES.map((share) => {
    const atM = posToM(segment, from + (to - from) * share);
    const side = outerEdgeM(segment, atM) + LANE_WIDTH_M + BESIDE_ROAD_M;
    return edgePoint(segment, atM, side);
  });
  const free = spots.find((spot) =>
    taken.every(
      (other) => Math.hypot(spot.x - other.x, spot.y - other.y) >= GOAL_CLEAR,
    ),
  );
  return free ?? spots[0] ?? null;
}
