import type { Connector, Junction, Turn } from "@/game/sim/level";
import { kmh } from "@/game/sim/units";

import {
  at,
  bezier,
  controlPoint,
  cross,
  dot,
  halfCircle,
  lengthOf,
  shapeGapMm,
  toMm,
  type Vec,
} from "./geometry";
import { arrival, departure, lanePoint, type Carriageway } from "./roads";
import { lightsFor } from "./lights";
import {
  CONFLICT_GAP_MM,
  TURN_SAFE_KMH,
  UTURN_SAFE_KMH,
  type NodeSource,
} from "./source";

export type Branch = {
  roadId: string;
  outward: Vec;
  arrival: Carriageway | null;
  departure: Carriageway | null;
};
export type Draft = {
  way: Carriageway;
  connector: Omit<Connector, "id" | "yieldTo" | "conflicts">;
};

const COS_30 = Math.sqrt(3) / 2;

export function turnBetween(inHeading: Vec, outHeading: Vec): Turn {
  const along = dot(inHeading, outHeading);
  if (along > COS_30) return "straight";
  if (along < -COS_30) return "uturn";
  return cross(inHeading, outHeading) > 0 ? "left" : "right";
}

function targetLane(
  turn: Turn,
  lane: number,
  lanes: number,
  toLanes: number,
): number {
  if (turn === "right") return Math.max(0, toLanes - (lanes - lane));
  return Math.min(lane, toLanes - 1);
}

function safeSpeed(turn: Turn, from: Carriageway): number {
  if (turn === "straight") return at(from.segment.limits, -1).mkmh;
  return kmh(turn === "uturn" ? UTURN_SAFE_KMH : TURN_SAFE_KMH);
}

export function connect(
  from: Carriageway,
  fromLane: number,
  to: Carriageway,
  fixed?: { turn: Turn; toLane: number },
): Draft {
  const [a, b] = [arrival(from), departure(to)];
  const turn = fixed?.turn ?? turnBetween(a.heading, b.heading);
  const toLane =
    fixed?.toLane ??
    targetLane(turn, fromLane, from.segment.lanes, to.segment.lanes);
  const [p0, p1] = [lanePoint(from, a, fromLane), lanePoint(to, b, toLane)];
  const back = to.segment.id === from.segment.oppositeId;
  const shape = (
    back
      ? halfCircle(p0, a.heading, p1)
      : bezier(p0, controlPoint(p0, a.heading, p1, b.heading), p1)
  ).map(toMm);
  return {
    way: from,
    connector: {
      from: from.segment.id,
      fromLane,
      to: to.segment.id,
      toLane,
      length: lengthOf(shape),
      turn,
      legal: from.arrows?.[fromLane]?.includes(turn) ?? true,
      safeMkmh: safeSpeed(turn, from),
      shape,
    },
  };
}

function conflict(a: Draft["connector"], b: Draft["connector"]): boolean {
  if (a.from === b.from && a.fromLane === b.fromLane) return false;
  if (a.to === b.to && a.toLane === b.toLane) return true;
  return shapeGapMm(a.shape, b.shape) < CONFLICT_GAP_MM;
}

export function finish(
  drafts: Draft[],
  yields: (self: Draft, other: Draft, conflicting: boolean) => boolean,
): Connector[] {
  return drafts.map((self, id) => {
    const conflicts: number[] = [];
    const yieldTo: number[] = [];
    drafts.forEach((other, otherId) => {
      if (otherId === id) return;
      const conflicting = conflict(self.connector, other.connector);
      if (conflicting) conflicts.push(otherId);
      if (yields(self, other, conflicting)) yieldTo.push(otherId);
    });
    const { shape, ...rest } = self.connector;
    return { id, ...rest, yieldTo, conflicts, shape };
  });
}

export function lanesOf(way: Carriageway): number[] {
  return Array.from({ length: way.segment.lanes }, (_, lane) => lane);
}

export function waysById(ways: (Carriageway | null)[]): Carriageway[] {
  return ways
    .filter((way) => way !== null)
    .sort((a, b) => a.segment.id - b.segment.id);
}

function turnsAcross(turn: Turn): boolean {
  return turn === "left" || turn === "uturn";
}

function exitsFor(way: Carriageway, departures: Carriageway[]): Carriageway[] {
  const heading = arrival(way).heading;
  const leftness = (to: Carriageway): number => {
    if (to.segment.id === way.segment.oppositeId) return Infinity;
    const out = departure(to).heading;
    return Math.atan2(cross(heading, out), dot(heading, out));
  };
  return departures.toSorted(
    (a, b) => leftness(b) - leftness(a) || a.segment.id - b.segment.id,
  );
}

function straightAhead(way: Carriageway, exits: Carriageway[]): number | null {
  const heading = arrival(way).heading;
  let nearest: number | null = null;
  let most = COS_30;
  exits.forEach((to, index) => {
    const along = dot(heading, departure(to).heading);
    if (along <= most) return;
    nearest = index;
    most = along;
  });
  return nearest;
}

export function buildJunction(
  id: number,
  node: NodeSource,
  branches: Branch[],
): Junction {
  if (node.control === "turnaround" && branches.length !== 1)
    throw new Error(`node ${node.id}: a turnaround has exactly one road`);
  const arrivals = waysById(branches.map((branch) => branch.arrival));
  const departures = waysById(branches.map((branch) => branch.departure));
  const routes = arrivals.map((way) => ({
    way,
    exits: exitsFor(way, departures),
  }));
  const drafts = routes.flatMap(({ way, exits }) =>
    lanesOf(way).flatMap((lane) => exits.map((to) => connect(way, lane, to))),
  );
  const major: string[] =
    node.control === "priority" ? (node.priorityRoad ?? []) : [];
  const onMajor = (draft: Draft): boolean =>
    draft.way.roadId !== null && major.includes(draft.way.roadId);
  return {
    id,
    roundabout: false,
    connectors: finish(drafts, (self, other, conflicting) => {
      if (!conflicting || onMajor(self) !== onMajor(other))
        return conflicting && onMajor(other);
      return (
        turnsAcross(self.connector.turn) &&
        !turnsAcross(other.connector.turn) &&
        self.connector.from !== other.connector.from
      );
    }),
    exits: routes.map(({ way, exits }) => ({
      from: way.segment.id,
      to: exits.map((to) => to.segment.id),
      straight: straightAhead(way, exits),
    })),
    lights: node.control === "lights" ? lightsFor(node, branches) : null,
  };
}
