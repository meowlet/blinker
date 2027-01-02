import { ASSET_IDS, type AssetId } from "@/game/assets/asset-ids";
import type { Junction, Level, Segment } from "@/game/sim/level";

import { LANE_WIDTH_M, type Point } from "./geometry";
import { limitSigns } from "./limit-signs";
import { WORLD_PER_M } from "./palette";
import { edgePoint, lengthM, outerEdgeM, posToM } from "./road-shapes";
import { roadSurfaces, surfaceGapM, toEdge } from "./road-surfaces";
import { givesWay } from "./sign-places";

const BESIDE_ROAD_M = 3.4;
export const POST_CLEAR_M = 1.5;
export const OWN_LINE_SHARE = 0.6;
const POST_BESIDE_M = [BESIDE_ROAD_M, 2.4, 1.6];
const SIGN_STEP_M = 2;
const LIMIT_STEP_M = 0.5;
const SIGN_BESIDE_M = [BESIDE_ROAD_M, 2.4, 1.6];
const SIGNS_APART = 5 * WORLD_PER_M;
const GOAL_SHARES = [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95];
const GOAL_CLEAR = 7 * WORLD_PER_M;

export type SignKind = "limit" | "noEntry" | "giveWay" | "noStopping";

export type SignSpot = Point & {
  kind: SignKind;
  mkmh: number;
  segmentId: number;
  atM: number;
};
export type LightSpot = Point & { junction: Junction; segmentId: number };

const SIGN_IDS: Record<Exclude<SignKind, "limit">, AssetId> = {
  noEntry: "sign-p-102",
  giveWay: "sign-w-208",
  noStopping: "sign-p-130",
};

function known(id: string): id is AssetId {
  return ASSET_IDS.some((asset) => asset === id);
}

export function signAsset({
  kind,
  mkmh,
}: Pick<SignSpot, "kind" | "mkmh">): AssetId | null {
  if (kind !== "limit") return SIGN_IDS[kind];
  const id = `sign-p-127-${Math.round(mkmh / 1000)}`;
  return known(id) ? id : null;
}

function kerbsideM(segment: Segment, atM: number, besideM: number): number {
  const pos = (atM / lengthM(segment)) * segment.length;
  const parked = segment.kerb.some((k) => k.from <= pos && pos <= k.to);
  return outerEdgeM(segment, atM) + (parked ? LANE_WIDTH_M : 0) + besideM;
}

function beside(
  level: Level,
  segment: Segment,
  atM: number,
  left = false,
  besideM = BESIDE_ROAD_M,
): Point {
  if (!left) return edgePoint(segment, atM, kerbsideM(segment, atM, besideM));
  const opposite = level.segments[segment.oppositeId ?? -1];
  const across = opposite
    ? kerbsideM(opposite, lengthM(opposite) - atM, besideM)
    : besideM;
  return edgePoint(segment, atM, -across);
}

type Slide = { stations: readonly number[]; beside: readonly number[] };

function stations(startM: number, stepM: number, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, n) => startM + n * stepM);
}

type Settled = Point & { atM: number };

function settled(
  level: Level,
  segment: Segment,
  slide: Slide,
  misfit: (at: Point) => number,
): Settled {
  const end = lengthM(segment);
  const startM = slide.stations[0] ?? 0;
  let best = { ...beside(level, segment, startM), atM: startM };
  let least = Infinity;
  for (const left of [false, true])
    for (const atM of slide.stations) {
      if (atM < 0 || atM > end) continue;
      for (const besideM of slide.beside) {
        const at = beside(level, segment, atM, left, besideM);
        const off = misfit(at);
        if (off <= 0) return { ...at, atM };
        if (off < least) [best, least] = [{ ...at, atM }, off];
      }
    }
  return best;
}

export function ownRoadGapsM(level: Level, segment: Segment, at: Point) {
  const { streets } = roadSurfaces(level);
  const own = streets.filter(
    (_, id) => id === segment.id || id === segment.oppositeId,
  );
  const others = streets.filter(
    (_, id) => id !== segment.id && id !== segment.oppositeId,
  );
  return {
    own: surfaceGapM(at, own.flat()),
    other: surfaceGapM(at, others.flat()),
  };
}

function clear(level: Level, at: Point): boolean {
  const { streets, rest } = roadSurfaces(level);
  return (
    surfaceGapM(at, rest) >= POST_CLEAR_M &&
    surfaceGapM(at, streets.flat()) >= POST_CLEAR_M
  );
}

export function signSpots(level: Level): SignSpot[] {
  const spots: SignSpot[] = [];
  const posts = lightSpots(level);
  const add = (
    kind: SignKind,
    segment: Segment,
    slide: Slide,
    mkmh = 0,
  ): void => {
    const at = settled(level, segment, slide, (point) => {
      if (!clear(level, point)) return Infinity;
      const crowded = [...posts, ...spots].some(
        (other) =>
          Math.hypot(point.x - other.x, point.y - other.y) < SIGNS_APART,
      );
      const { own, other } = ownRoadGapsM(level, segment, point);
      return own < other && !crowded ? 0 : 1 + own / other;
    });
    spots.push({ ...at, kind, mkmh, segmentId: segment.id });
  };
  for (const { segment, atM, backToM, onToM, mkmh } of limitSigns(level))
    add(
      "limit",
      segment,
      {
        stations: [
          ...stations(atM, -LIMIT_STEP_M, (atM - backToM) / LIMIT_STEP_M),
          ...stations(atM, LIMIT_STEP_M, (onToM - atM) / LIMIT_STEP_M).slice(1),
        ],
        beside: SIGN_BESIDE_M,
      },
      mkmh,
    );
  for (const segment of level.segments) {
    const end = lengthM(segment);
    const slide = (startM: number, stepM: number) => ({
      stations: stations(startM, stepM, 30),
      beside: [BESIDE_ROAD_M],
    });
    if (segment.noEntry) add("noEntry", segment, slide(5, SIGN_STEP_M));
    if (givesWay(level, segment))
      add("giveWay", segment, slide(end - 7, -SIGN_STEP_M));
    for (const kerb of segment.kerb)
      if (kerb.noStopping)
        add(
          "noStopping",
          segment,
          slide(posToM(segment, kerb.from) + 5, SIGN_STEP_M),
        );
  }
  return spots;
}

function litApproaches(
  level: Level,
): { junction: Junction; segment: Segment }[] {
  return level.junctions.flatMap((junction) =>
    (junction.lights?.phases ?? []).flatMap((phase) => {
      const segment = level.segments[phase.segmentId];
      return segment ? [{ junction, segment }] : [];
    }),
  );
}

export function stopLineGapM(segment: Segment, at: Point): number {
  const end = lengthM(segment);
  const inner = edgePoint(segment, end, 0);
  const outer = edgePoint(segment, end, outerEdgeM(segment, end));
  return toEdge(at, inner.x, inner.y, outer.x, outer.y) / WORLD_PER_M;
}

export function otherLineShare(level: Level, segment: Segment, at: Point) {
  let share = 0;
  for (const other of litApproaches(level))
    if (other.segment !== segment)
      share = Math.max(
        share,
        stopLineGapM(segment, at) / stopLineGapM(other.segment, at),
      );
  return share;
}

export function lightSpots(level: Level): LightSpot[] {
  return litApproaches(level).map(({ junction, segment }) => {
    const slide = {
      stations: stations(lengthM(segment) - 1.5, -0.5, 20),
      beside: POST_BESIDE_M,
    };
    const at = settled(level, segment, slide, (point) => {
      if (!clear(level, point)) return Infinity;
      const share = otherLineShare(level, segment, point);
      return share <= OWN_LINE_SHARE ? 0 : share;
    });
    return { ...at, junction, segmentId: segment.id };
  });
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
