import { connectorAhead, defaultExit, type Ahead } from "./exits";
import { settleAtEnd } from "./lane-change";
import { roomBeforeLaneEnd } from "./lane-room";
import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Connector,
  type Junction,
  type Level,
} from "./level";
import type { Car, Place } from "./run-state";
import { LANE_CHANGE_TICKS } from "./tuning";

export type JunctionEvent =
  | {
      kind: "enter";
      junction: Junction;
      connector: Connector;
      signal: Car["signal"];
      signalTicks: number;
      changingLane: boolean;
      couldStopOnYellow: boolean | null;
    }
  | { kind: "leave"; junction: Junction; connector: Connector };

export type Route = { exits: readonly number[]; used: number };

export type Hazards = {
  closed(ahead: Ahead, toLine: number): boolean;
  blockedIn(place: Place, gone: number): number;
};

type Heading = Pick<Car, "place" | "laneChange" | "exit"> & { route?: Route };

export type Driver = Car & { route?: Route };

export const FAR = 1_000_000_000_000;
const MAX_CROSSINGS = 4;

function laneAcross(level: Level, heading: Heading): number | null {
  const { place, laneChange } = heading;
  if (place.kind !== "segment") return null;
  const kerb = segmentOf(level, place.id).lanes;
  if (laneChange === null) return place.lane < kerb ? place.lane : null;
  if (place.lane >= kerb || laneChange.to >= kerb) return null;
  return laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS
    ? laneChange.to
    : place.lane;
}

function exitOnto(level: Level, route: Route | undefined, segmentId: number) {
  return route
    ? (route.exits[route.used] ?? null)
    : defaultExit(level, segmentId);
}

function roomFrom(
  level: Level,
  heading: Heading,
  reach: number,
  hazards: Hazards | undefined,
  gone: number,
): number {
  const { place, route } = heading;
  const blocked = hazards ? hazards.blockedIn(place, gone) : FAR;
  if (place.kind === "connector") {
    const connector = connectorOf(
      junctionOf(level, place.junctionId),
      place.id,
    );
    const toEnd = connector.length - place.pos;
    if (blocked < toEnd) return gone > 0 ? Math.max(0, blocked) : blocked;
    if (toEnd >= reach) return toEnd;
    const onto: Heading = {
      place: {
        kind: "segment",
        id: connector.to,
        lane: connector.toLane,
        pos: 0,
      },
      laneChange: null,
      exit: exitOnto(level, route, connector.to),
      ...(route && { route }),
    };
    return toEnd + roomFrom(level, onto, reach - toEnd, hazards, gone + toEnd);
  }
  const toEnd = segmentOf(level, place.id).length - place.pos;
  const nearest = Math.min(blocked, roomBeforeLaneEnd(level, heading, toEnd));
  if (nearest < toEnd) return gone > 0 ? Math.max(0, nearest) : nearest;
  const lane = laneAcross(level, heading);
  if (lane === -1) return FAR;
  const ahead =
    lane === null ? null : connectorAhead(level, place.id, lane, heading.exit);
  if (!ahead) return route ? FAR : toEnd;
  if (toEnd >= reach || hazards?.closed(ahead, gone + toEnd)) return toEnd;
  const { junction, connector } = ahead;
  const onto: Heading = {
    place: {
      kind: "connector",
      id: connector.id,
      junctionId: junction.id,
      pos: 0,
    },
    laneChange: null,
    exit: null,
    ...(route && { route: { ...route, used: route.used + 1 } }),
  };
  return toEnd + roomFrom(level, onto, reach - toEnd, hazards, gone + toEnd);
}

export function roomAhead(
  level: Level,
  car: Heading,
  reach: number,
  hazards?: Hazards,
): number {
  return Math.min(FAR, roomFrom(level, car, reach, hazards, 0));
}

function moved(car: Driver, by: number): Driver {
  if (by <= 0) return car;
  return { ...car, place: { ...car.place, pos: car.place.pos + by } };
}

function entered(car: Driver, { junction, connector }: Ahead): Driver {
  const place: Place = {
    kind: "connector",
    id: connector.id,
    junctionId: junction.id,
    pos: 0,
  };
  const { route } = car;
  return {
    ...car,
    place,
    laneWish: null,
    couldStopOnYellow: null,
    ...(route && { route: { ...route, used: route.used + 1 } }),
  };
}

function left(level: Level, car: Driver, connector: Connector): Driver {
  return {
    ...car,
    place: {
      kind: "segment",
      id: connector.to,
      lane: connector.toLane,
      pos: 0,
    },
    via: connector.id,
    signal: "off",
    signalTicks: 0,
    exit: exitOnto(level, car.route, connector.to),
  };
}

function ranOffOncoming(level: Level, { place, laneChange }: Car): boolean {
  return (
    place.kind === "segment" &&
    laneChange === null &&
    place.lane === -1 &&
    place.pos >= segmentOf(level, place.id).length
  );
}

export function travel(
  level: Level,
  car: Driver,
  distance: number,
): { car: Driver; events: JunctionEvent[]; voided: boolean } {
  const events: JunctionEvent[] = [];
  let next = car;
  let rest = distance;
  for (;;) {
    const { place } = next;
    const spent = events.length >= MAX_CROSSINGS;
    if (place.kind === "connector") {
      const junction = junctionOf(level, place.junctionId);
      const connector = connectorOf(junction, place.id);
      const room = connector.length - place.pos;
      if (rest <= room || spent) {
        next = moved(next, Math.min(rest, room));
        break;
      }
      rest -= room;
      next = left(level, next, connector);
      events.push({ kind: "leave", junction, connector });
      continue;
    }
    const room = segmentOf(level, place.id).length - place.pos;
    if (rest <= room || spent) {
      next = moved(next, Math.min(rest, room));
      break;
    }
    const lane = laneAcross(level, next);
    const ahead =
      lane === null || lane === -1
        ? null
        : connectorAhead(level, place.id, lane, next.exit);
    if (!ahead) {
      next = moved(lane === -1 ? settleAtEnd(next) : next, room);
      break;
    }
    events.push({
      kind: "enter",
      ...ahead,
      signal: next.signal,
      signalTicks: Math.max(0, next.signalTicks - 1),
      changingLane: next.laneChange !== null,
      couldStopOnYellow: next.couldStopOnYellow,
    });
    rest -= room;
    next = entered(settleAtEnd(next), ahead);
  }
  return { car: next, events, voided: ranOffOncoming(level, next) };
}
