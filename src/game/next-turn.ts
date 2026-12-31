import type { Connector, Level, Segment } from "@/game/sim/level";
import type { Place } from "@/game/sim/run-state";
import { POS_PER_METRE } from "@/game/sim/units";

export const HINT_FROM_M = 150;
export const HINT_NOW_UNDER_M = 15;
export const HINT_STEP_M = 10;

export type TurnKind = "left" | "right" | "uturn" | "roundabout";

export type NextTurn = {
  turn: TurnKind;
  exit: number | null;
  distanceM: number;
};

export type TurnHint = {
  turn: TurnKind;
  exit: number | null;
  metres: number;
};

function linkBetween(
  level: Level,
  from: Segment,
  toId: number,
): Connector | null {
  const links =
    level.junctions[from.to]?.connectors.filter(
      (c) => c.from === from.id && c.to === toId,
    ) ?? [];
  return links.find((c) => c.legal) ?? links[0] ?? null;
}

function opensExit(level: Level, ring: Segment): boolean {
  return (level.junctions[ring.to]?.connectors ?? []).some(
    (c) => c.from === ring.id && level.segments[c.to]?.ring === false,
  );
}

function exitNumber(
  level: Level,
  guide: readonly number[],
  from: number,
): number {
  let count = 0;
  for (let n = from; n < guide.length - 1; n++) {
    const segment = level.segments[guide[n] ?? -1];
    const onto = level.segments[guide[n + 1] ?? -1];
    if (!segment || !onto) break;
    if (segment.ring && opensExit(level, segment)) count += 1;
    if (!onto.ring) break;
  }
  return count;
}

function placeOnGuide(
  level: Level,
  guide: readonly number[],
  place: Place,
): { index: number; left: number } | null {
  if (place.kind === "segment") {
    const segment = level.segments[place.id];
    const index = guide.indexOf(place.id);
    if (!segment || index === -1) return null;
    return { index, left: segment.length - place.pos };
  }
  const connector = level.junctions[place.junctionId]?.connectors[place.id];
  const onto = level.segments[connector?.to ?? -1];
  if (!connector || !onto) return null;
  const index = guide.indexOf(connector.to);
  if (index < 1 || guide[index - 1] !== connector.from) return null;
  return { index, left: connector.length - place.pos + onto.length };
}

export function nextTurn(
  level: Level,
  guide: readonly number[],
  place: Place,
): NextTurn | null {
  const from = placeOnGuide(level, guide, place);
  if (!from) return null;
  let left = from.left;
  for (let n = from.index; n < guide.length - 1; n++) {
    const segment = level.segments[guide[n] ?? -1];
    const onto = level.segments[guide[n + 1] ?? -1];
    const link = segment && onto ? linkBetween(level, segment, onto.id) : null;
    if (!segment || !onto || !link) return null;
    const distanceM = left / POS_PER_METRE;
    if (level.junctions[segment.to]?.roundabout) {
      if (!segment.ring || !onto.ring) {
        const counted = segment.ring ? from.index : n;
        return {
          turn: "roundabout",
          exit: exitNumber(level, guide, counted),
          distanceM,
        };
      }
    } else if (link.turn !== "straight") {
      return { turn: link.turn, exit: null, distanceM };
    }
    left += link.length + onto.length;
  }
  return null;
}

export function turnHint(next: NextTurn | null): TurnHint | null {
  if (!next || next.distanceM > HINT_FROM_M) return null;
  const metres =
    next.distanceM < HINT_NOW_UNDER_M
      ? 0
      : Math.round(next.distanceM / HINT_STEP_M) * HINT_STEP_M;
  return { turn: next.turn, exit: next.exit, metres };
}

export function sameTurnHint(a: TurnHint | null, b: TurnHint | null): boolean {
  if (a === null || b === null) return a === b;
  return a.turn === b.turn && a.exit === b.exit && a.metres === b.metres;
}
