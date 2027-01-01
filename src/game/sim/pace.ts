import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import type { Place } from "./run-state";
import { autoStopDecel } from "./speed";

const FULL_GRIP = 1000;

function before(cap: number, away: number, decel: number): number {
  if (away <= 0) return cap;
  return Math.floor(Math.sqrt(cap * cap + 2 * decel * away));
}

export function paceBefore(level: Level, place: Place, gone: number): number {
  const decel = autoStopDecel(level.grip);
  const gripped = (mkmh: number) => Math.floor((mkmh * level.grip) / FULL_GRIP);
  if (place.kind === "connector") {
    const connector = connectorOf(
      junctionOf(level, place.junctionId),
      place.id,
    );
    return before(gripped(connector.safeMkmh), gone, decel);
  }
  const road = segmentOf(level, place.id);
  let pace = Number.MAX_SAFE_INTEGER;
  road.limits.forEach((limit, n) => {
    const until = road.limits[n + 1]?.from ?? road.length;
    if (until < place.pos) return;
    const away = gone + Math.max(0, limit.from - place.pos);
    pace = Math.min(pace, before(limit.mkmh, away, decel));
  });
  for (const curve of road.curves) {
    if (curve.to < place.pos) continue;
    const away = gone + Math.max(0, curve.from - place.pos);
    pace = Math.min(pace, before(gripped(curve.safeMkmh), away, decel));
  }
  return pace;
}
