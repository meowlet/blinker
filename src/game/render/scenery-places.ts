import type { AssetId } from "@/game/assets/asset-ids";
import type { Level, Segment } from "@/game/sim/level";

import { LANE_WIDTH_M, pointAt, type Point } from "./geometry";
import { WORLD_PER_M } from "./palette";
import { edgePoint, lengthM, outerEdgeM } from "./road-shapes";
import { roadSurfaces, surfaceGapM } from "./road-surfaces";
import { goalSpot, lightSpots, signSpots } from "./sign-spots";

export const SCENERY_MARGIN_M = 2;
export const SIGN_CLEAR_M = 5;
const APART_M = 1.5;

export type SceneryId =
  "tree-a" | "tree-b" | "building-a" | "building-b" | "building-c";

export type SceneryPlace = Point & {
  id: SceneryId;
  rotation: number;
  radiusM: number;
};

export type Ground = { surfaces: number[][]; posts: Point[] };

const TREES = [
  { id: "tree-a", radiusM: 2.8 },
  { id: "tree-b", radiusM: 2.1 },
] as const satisfies readonly { id: AssetId; radiusM: number }[];
const BUILDINGS = [
  { id: "building-a", radiusM: 10 },
  { id: "building-b", radiusM: 10.9 },
  { id: "building-c", radiusM: 9.9 },
] as const satisfies readonly { id: AssetId; radiusM: number }[];

export function seeded(text: string): () => number {
  let state = 2166136261;
  for (let n = 0; n < text.length; n++)
    state = Math.imul(state ^ text.charCodeAt(n), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function ground(level: Level): Ground {
  const { streets, rest } = roadSurfaces(level);
  const spot = goalSpot(level);
  return {
    surfaces: [...streets.flat(), ...rest],
    posts: [...signSpots(level), ...lightSpots(level), ...(spot ? [spot] : [])],
  };
}

export function clearanceM(at: Point, { surfaces, posts }: Ground): number {
  let nearest = surfaceGapM(at, surfaces);
  for (const post of posts)
    nearest = Math.min(
      nearest,
      Math.hypot(at.x - post.x, at.y - post.y) / WORLD_PER_M -
        (SIGN_CLEAR_M - SCENERY_MARGIN_M),
    );
  return nearest;
}

function fits(place: SceneryPlace, placed: SceneryPlace[], open: Ground) {
  if (clearanceM(place, open) < place.radiusM + SCENERY_MARGIN_M) return false;
  return placed.every(
    (other) =>
      Math.hypot(place.x - other.x, place.y - other.y) / WORLD_PER_M >=
      place.radiusM + other.radiusM + APART_M,
  );
}

function along(
  segment: Segment,
  random: () => number,
  first: number,
  gap: readonly [number, number],
  place: (atM: number) => void,
): void {
  const end = lengthM(segment) - first;
  for (
    let at = first + random() * gap[0];
    at < end;
    at += gap[0] + random() * (gap[1] - gap[0])
  )
    place(at);
}

export function sceneryPlaces(level: Level): SceneryPlace[] {
  const random = seeded(level.id);
  const open = ground(level);
  const placed: SceneryPlace[] = [];
  const streets = level.segments.filter((segment) => !segment.ring);

  for (const segment of streets)
    along(segment, random, 25, [60, 130], (atM) => {
      const kind = BUILDINGS[Math.floor(random() * BUILDINGS.length)];
      const back = 12 + random() * 10;
      const turns = Math.floor(random() * 2);
      if (!kind || random() < 0.35) return;
      const place = {
        ...edgePoint(
          segment,
          atM,
          outerEdgeM(segment, atM) + LANE_WIDTH_M + back + kind.radiusM,
        ),
        ...kind,
        rotation: -pointAt(segment.shape, atM).heading + (turns * Math.PI) / 2,
      };
      if (fits(place, placed, open)) placed.push(place);
    });

  for (const segment of streets)
    along(segment, random, 12, [22, 58], (atM) => {
      const kind = TREES[Math.floor(random() * TREES.length)];
      const back = 2.5 + random() * 3;
      const rotation = random() * Math.PI * 2;
      if (!kind || random() < 0.3) return;
      for (const lane of [0, LANE_WIDTH_M]) {
        const place = {
          ...edgePoint(
            segment,
            atM,
            outerEdgeM(segment, atM) + lane + back + kind.radiusM,
          ),
          ...kind,
          rotation,
        };
        if (!fits(place, placed, open)) continue;
        placed.push(place);
        return;
      }
    });

  return placed;
}
