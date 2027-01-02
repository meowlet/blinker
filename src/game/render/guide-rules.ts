import { connectorAhead } from "@/game/sim/exits";
import type { Connector, Level, Segment } from "@/game/sim/level";
import type { Car } from "@/game/sim/run-state";
import { MKMH_PER_KMH } from "@/game/sim/units";

import { lengthM, posToM } from "./road-shapes";

export const ARROW_WITHIN_M = 60;
export const CHEVRONS_WITHIN_M = 40;
export const CHEVRONS_UNDER_MKMH = 20 * MKMH_PER_KMH;

export type Guide = {
  segment: Segment;
  taken: Connector | null;
  arrow: boolean;
  others: Segment[];
};

export function guideFor(level: Level, car: Car): Guide | null {
  const { place } = car;
  if (place.kind !== "segment") return null;
  const segment = level.segments[place.id];
  const junction = segment ? level.junctions[segment.to] : undefined;
  if (!segment || !junction) return null;
  const lane = Math.min(segment.lanes - 1, Math.max(0, place.lane));
  const taken =
    connectorAhead(level, segment.id, lane, car.exit)?.connector ?? null;
  const leftM = lengthM(segment) - posToM(segment, place.pos);
  const choosing =
    leftM <= CHEVRONS_WITHIN_M && car.speed < CHEVRONS_UNDER_MKMH;
  const exits = junction.exits.find((entry) => entry.from === segment.id);
  const others = choosing
    ? (exits?.to ?? [])
        .filter((id) => id !== taken?.to && id !== segment.oppositeId)
        .flatMap((id) => level.segments[id] ?? [])
    : [];
  return { segment, taken, arrow: leftM <= ARROW_WITHIN_M, others };
}

export function guideKey(guide: Guide | null, car: Car): string {
  if (!guide) return "none";
  const { place } = car;
  const lane = place.kind === "segment" ? place.lane : 0;
  const others = guide.others.map(({ id }) => id).join(",");
  return `${guide.segment.id}:${lane}:${car.exit}:${guide.arrow}:${others}`;
}
