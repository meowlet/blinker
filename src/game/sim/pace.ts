import { connectorAhead } from "./exits";
import { connectorOf, junctionOf, segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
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
    if (until <= place.pos) return;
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

const LONGEST_RUN_TICKS = 600;

export function slowsBeforeRed(
  level: Level,
  place: Place,
  speed: number,
  exit: number | null,
  tick: number,
): boolean {
  if (place.kind !== "segment") return true;
  const road = segmentOf(level, place.id);
  const ahead = connectorAhead(level, place.id, place.lane, exit);
  if (!ahead) return true;
  const decel = autoStopDecel(level.grip);
  const safe = Math.floor((ahead.connector.safeMkmh * level.grip) / FULL_GRIP);
  let left = road.length - place.pos;
  let ticks = 0;
  while (left > 0 && ticks < LONGEST_RUN_TICKS) {
    left -= Math.max(1, Math.min(speed, before(safe, left, decel)));
    ticks += 1;
  }
  return lightAt(ahead.junction, place.id, tick + ticks) !== "red";
}
