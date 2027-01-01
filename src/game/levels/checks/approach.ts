import type { Level, Segment } from "@/game/sim/level";
import { BRAKE_MAX } from "@/game/sim/tuning";

const FULL_GRIP = 1000;
const SEEN_TICKS = 120;

type Zone = Segment["limits"][number];

function needed(level: Level, from: number, to: number): number {
  const decel = Math.floor((BRAKE_MAX * level.grip) / FULL_GRIP);
  return Math.floor((from * from - to * to) / (2 * decel)) + from * SEEN_TICKS;
}

function dropBefore(
  level: Level,
  zones: readonly Zone[],
  at: number,
  room: number,
  slow: number,
): boolean {
  const index = zones.findLastIndex((zone) => zone.from <= at);
  const zone = zones[index];
  const faster = zones[index - 1];
  if (!zone || !faster || faster.mkmh <= slow) return false;
  return room + at - zone.from < needed(level, faster.mkmh, slow);
}

function shortApproach(level: Level, segment: Segment, id: number): boolean {
  return segment.curves.some((curve) => {
    const slow = curve.safeMkmh;
    if (slow <= 0) return false;
    if (dropBefore(level, segment.limits, curve.from, 0, slow)) return true;
    if ((segment.limits[1]?.from ?? segment.length) < curve.from) return false;
    return level.junctions.some((junction) =>
      junction.connectors.some((connector) => {
        if (connector.to !== id || connector.safeMkmh <= slow) return false;
        const before = level.segments[connector.from];
        if (!before) return false;
        const last = before.limits.at(-1);
        const room = connector.length + curve.from;
        if (last && last.mkmh > slow)
          return room < needed(level, last.mkmh, slow);
        return dropBefore(level, before.limits, before.length, room, slow);
      }),
    );
  });
}

export function approachErrors(level: Level): string[] {
  return level.segments.flatMap((segment, id) =>
    shortApproach(level, segment, id)
      ? [
          `segment ${id}: the limit drops too close before a curve to brake for it`,
        ]
      : [],
  );
}
