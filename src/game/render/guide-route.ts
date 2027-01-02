import type { Connector, Level, Segment } from "@/game/sim/level";

import { laneOffsetM } from "./geometry";
import { edgePoint, lengthM, posToM, shapeToWorld } from "./road-shapes";

const STEP_M = 2;
const SHIFT_M = 40;
const INTO_GOAL_M = 20;
const KERB_SHARE = 0.5;

function connectorBetween(
  level: Level,
  from: Segment,
  toId: number,
  lane: number,
): Connector | null {
  const options =
    level.junctions[from.to]?.connectors.filter(
      (c) => c.from === from.id && c.to === toId,
    ) ?? [];
  const legal = options.filter((c) => c.legal);
  let best: Connector | null = null;
  for (const option of legal.length > 0 ? legal : options)
    if (
      best === null ||
      Math.abs(option.fromLane - lane) < Math.abs(best.fromLane - lane)
    )
      best = option;
  return best;
}

function along(
  segment: Segment,
  fromM: number,
  toM: number,
  laneIn: number,
  laneOut: number,
  shiftFromM: number,
  shiftM: number,
): number[] {
  const offsetIn = laneOffsetM(segment, laneIn);
  const offsetOut = laneOffsetM(segment, laneOut);
  const flat: number[] = [];
  const steps = Math.max(1, Math.ceil((toM - fromM) / STEP_M));
  for (let n = 0; n <= steps; n++) {
    const at = fromM + ((toM - fromM) * n) / steps;
    const part = Math.min(1, Math.max(0, (at - shiftFromM) / shiftM));
    const eased = part * part * (3 - 2 * part);
    const point = edgePoint(
      segment,
      at,
      offsetIn + (offsetOut - offsetIn) * eased,
    );
    flat.push(point.x, point.y);
  }
  return flat;
}

function kerbSpan(segment: Segment, atM: number) {
  let fromM = atM;
  let toM = atM;
  let grew = true;
  while (grew) {
    grew = false;
    for (const kerb of segment.kerb) {
      const start = posToM(segment, kerb.from);
      const end = posToM(segment, kerb.to);
      if (kerb.noStopping || start > toM || end < fromM) continue;
      if (start < fromM || end > toM) grew = true;
      fromM = Math.min(fromM, start);
      toM = Math.max(toM, end);
    }
  }
  return { fromM, toM };
}

export function guideRoute(level: Level): number[] {
  const flat: number[] = [];
  let laneIn = level.segments[level.start.segmentId]?.lanes ?? 0;
  level.guide.forEach((id, index) => {
    const segment = level.segments[id];
    if (!segment) return;
    const end = lengthM(segment);
    const fromM = index === 0 ? posToM(segment, level.start.pos) : 0;
    const nextId = level.guide[index + 1];
    if (nextId === undefined) {
      const goalFromM = posToM(segment, level.goal.from);
      const goalToM = posToM(segment, level.goal.to);
      const shiftFromM = Math.max(
        fromM,
        kerbSpan(segment, goalFromM).fromM,
        goalFromM - INTO_GOAL_M,
      );
      flat.push(
        ...along(
          segment,
          fromM,
          (goalFromM + goalToM) / 2,
          laneIn,
          segment.lanes,
          shiftFromM,
          Math.max(1, goalFromM - shiftFromM),
        ),
      );
      return;
    }
    const connector = connectorBetween(level, segment, nextId, laneIn);
    const laneOut = connector?.fromLane ?? laneIn;
    const onKerb = laneIn === segment.lanes;
    const room = onKerb ? kerbSpan(segment, fromM).toM - fromM : end - fromM;
    const shiftM = Math.max(1, Math.min(SHIFT_M, room * KERB_SHARE));
    const shiftFromM = onKerb ? fromM : fromM + Math.min(SHIFT_M, room / 4);
    flat.push(
      ...along(segment, fromM, end, laneIn, laneOut, shiftFromM, shiftM),
    );
    if (!connector) return;
    flat.push(...shapeToWorld(connector.shape));
    laneIn = connector.toLane;
  });
  return flat;
}
