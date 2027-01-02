import type { Level, Segment } from "@/game/sim/level";

import { lengthM, posToM } from "./road-shapes";

export const LIMIT_BACK_M = 10;
export const AFTER_JUNCTION_M = 2;
export const AFTER_JUNCTION_MAX_M = 12;
const BEFORE_RING_M = 1;
const CROSSROADS_ARMS = 3;

export type LimitSign = {
  segment: Segment;
  changeM: number;
  atM: number;
  backToM: number;
  onToM: number;
  mkmh: number;
};

function endLimit(segment: Segment): number {
  return segment.limits.at(-1)?.mkmh ?? 0;
}

export function waysIn(level: Level, segment: Segment): Segment[] {
  const junction = level.junctions[segment.from];
  const ids = new Set(
    (junction?.connectors ?? [])
      .filter((connector) => connector.to === segment.id)
      .map((connector) => connector.from),
  );
  return level.segments.filter(({ id }) => ids.has(id));
}

function signedAtStart(level: Level, segment: Segment, mkmh: number) {
  const junction = level.junctions[segment.from];
  const arms = new Set(junction?.connectors.map(({ from }) => from));
  const ways = waysIn(level, segment);
  return (
    arms.size >= CROSSROADS_ARMS ||
    ways.length === 0 ||
    ways.some((way) => endLimit(way) !== mkmh)
  );
}

function ringAhead(level: Level, segment: Segment): Segment | null {
  const junction = level.junctions[segment.to];
  const onto = (junction?.connectors ?? [])
    .filter((connector) => connector.from === segment.id)
    .map((connector) => level.segments[connector.to]);
  const ring = onto.find((next) => next?.ring);
  return ring && onto.every((next) => next?.ring) ? ring : null;
}

export function limitSigns(level: Level): LimitSign[] {
  const signs: LimitSign[] = [];
  for (const segment of level.segments) {
    if (segment.ring) continue;
    const end = lengthM(segment);
    segment.limits.forEach(({ from, mkmh }, n) => {
      const before = segment.limits[n - 1];
      if (!before) {
        if (signedAtStart(level, segment, mkmh))
          signs.push({
            segment,
            changeM: 0,
            atM: Math.min(end, AFTER_JUNCTION_M),
            backToM: 0,
            onToM: Math.min(end, AFTER_JUNCTION_MAX_M),
            mkmh,
          });
        return;
      }
      if (before.mkmh === mkmh) return;
      const changeM = posToM(segment, from);
      const backToM = Math.max(0, changeM - LIMIT_BACK_M);
      signs.push({
        segment,
        changeM,
        atM: changeM,
        backToM,
        onToM: changeM,
        mkmh,
      });
    });
    const ring = ringAhead(level, segment);
    const onRing = ring?.limits[0]?.mkmh;
    if (onRing !== undefined && onRing !== endLimit(segment))
      signs.push({
        segment,
        changeM: end,
        atM: Math.max(0, end - BEFORE_RING_M),
        backToM: Math.max(0, end - LIMIT_BACK_M),
        onToM: Math.max(0, end - BEFORE_RING_M),
        mkmh: onRing,
      });
  }
  return signs;
}
