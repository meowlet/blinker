import type { Level, Segment } from "@/game/sim/level";
import type { Car } from "@/game/sim/run-state";
import { POS_PER_METRE } from "@/game/sim/units";

import {
  aroundRing,
  linkBetween,
  rebasedEntry,
  trackRingEntry,
} from "./next-turn-ring";
import { routeBack } from "./route-back";

export const HINT_FROM_M = 150;
export const HINT_NOW_UNDER_M = 15;
export const HINT_STEP_M = 10;
export const PICK_WITHIN_M = 60;

export type TurnKind = "left" | "right" | "uturn" | "roundabout" | "straight";
export type Press = "left" | "right" | "either";
export type Driver = Pick<Car, "place" | "exit">;

export type NextTurn = {
  turn: TurnKind;
  exit: number | null;
  ordinal: number | null;
  distanceM: number;
  reachM: number;
  last: boolean;
  press: Press | null;
  rejoin: boolean;
};

export type TurnHint = {
  turn: TurnKind;
  exit: number | null;
  ordinal: number | null;
  metres: number;
  onRoute: boolean;
  press: Press | null;
  rejoin: boolean;
};

type Spot = {
  path: readonly number[];
  at: number;
  left: number;
  rejoin: boolean;
  choosing: boolean;
};

function exitsOf(level: Level, segment: Segment): readonly number[] {
  const entry = level.junctions[segment.to]?.exits.find(
    (e) => e.from === segment.id,
  );
  return entry?.to ?? [];
}

function turnsOf(level: Level, segment: Segment, turn: string): number[] {
  return exitsOf(level, segment).filter(
    (id) => linkBetween(level, segment, id)?.turn === turn,
  );
}

function ways(level: Level, segment: Segment): number {
  const exits = exitsOf(level, segment);
  return exits.length - turnsOf(level, segment, "uturn").length;
}

function pressFor(
  level: Level,
  segment: Segment,
  wantedId: number,
  chosen: number | null,
): Press | null {
  const want = exitsOf(level, segment).indexOf(wantedId);
  if (want === -1 || chosen === want) return null;
  if (chosen === null) return "either";
  return chosen < want ? "right" : "left";
}

function spotOf(
  level: Level,
  guide: readonly number[],
  { place }: Driver,
): Spot | null {
  const link =
    place.kind === "connector"
      ? level.junctions[place.junctionId]?.connectors[place.id]
      : undefined;
  const segment =
    level.segments[link?.to ?? (place.kind === "segment" ? place.id : -1)];
  if (!segment) return null;
  const left = segment.length - (link ? place.pos - link.length : place.pos);
  const choosing = place.kind === "segment";
  const at = guide.indexOf(segment.id);
  if (at !== -1) return { path: guide, at, left, rejoin: false, choosing };
  const path = routeBack(level, guide, segment.id);
  return path ? { path, at: 0, left, rejoin: true, choosing } : null;
}

export function trackTurnEntry(
  level: Level,
  guide: readonly number[],
  driver: Driver,
  previous: number | undefined,
): number | undefined {
  const entry = trackRingEntry(level, driver, previous);
  if (entry === undefined) return undefined;
  const spot = spotOf(level, guide, driver);
  return spot ? rebasedEntry(level, spot.path, spot.at, entry) : entry;
}

export function nextTurn(
  level: Level,
  guide: readonly number[],
  driver: Driver,
  ringEntry?: number,
): NextTurn | null {
  const spot = spotOf(level, guide, driver);
  if (!spot) return null;
  const { path, rejoin } = spot;
  let left = spot.left;
  for (let n = spot.at; n < path.length - 1; n++) {
    const segment = level.segments[path[n] ?? -1];
    const onto = level.segments[path[n + 1] ?? -1];
    const link = segment && onto ? linkBetween(level, segment, onto.id) : null;
    if (!segment || !onto || !link) return null;
    const press =
      spot.choosing && n === spot.at
        ? pressFor(level, segment, onto.id, driver.exit)
        : null;
    const reachM = left / POS_PER_METRE;
    const plain = { exit: null, ordinal: null, distanceM: reachM, reachM };
    if (level.junctions[segment.to]?.roundabout) {
      const ring = aroundRing(level, path, n, ringEntry);
      if (!ring) return null;
      return {
        turn: "roundabout",
        exit: ring.exit,
        ordinal: null,
        distanceM: (left + ring.around) / POS_PER_METRE,
        reachM,
        last: ring.last,
        press,
        rejoin,
      };
    }
    if (link.turn !== "straight") {
      const alike = turnsOf(level, segment, link.turn);
      const ordinal = alike.length > 1 ? alike.indexOf(onto.id) + 1 : null;
      return { ...plain, turn: link.turn, ordinal, last: true, press, rejoin };
    }
    const decides = ways(level, segment) > 1;
    if (press !== null || (rejoin && decides))
      return { ...plain, turn: "straight", last: true, press, rejoin };
    if (decides) return null;
    left += link.length + onto.length;
  }
  if (!rejoin) return null;
  const reachM = spot.left / POS_PER_METRE;
  return {
    turn: "straight",
    exit: null,
    ordinal: null,
    distanceM: reachM,
    reachM,
    last: true,
    press: null,
    rejoin,
  };
}

function shownMetres({ turn, distanceM, last }: NextTurn): number {
  const stepped = Math.round(distanceM / HINT_STEP_M) * HINT_STEP_M;
  if (turn === "roundabout") return last ? 0 : Math.max(HINT_STEP_M, stepped);
  return distanceM < HINT_NOW_UNDER_M ? 0 : stepped;
}

export function turnHint(next: NextTurn | null): TurnHint | null {
  if (!next || (!next.rejoin && next.reachM > HINT_FROM_M)) return null;
  const asked = next.rejoin || next.reachM <= PICK_WITHIN_M;
  return {
    turn: next.turn,
    exit: next.exit,
    ordinal: next.ordinal,
    metres: shownMetres(next),
    onRoute: next.press === null,
    press: asked ? next.press : null,
    rejoin: next.rejoin,
  };
}

export function sameTurnHint(a: TurnHint | null, b: TurnHint | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.turn === b.turn &&
    a.exit === b.exit &&
    a.ordinal === b.ordinal &&
    a.metres === b.metres &&
    a.onRoute === b.onRoute &&
    a.press === b.press &&
    a.rejoin === b.rejoin
  );
}
