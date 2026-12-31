import { connectorAhead, defaultExit, type Ahead } from "./exits";
import { roomBeforeLaneEnd, settleAtEnd } from "./lane-change";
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

export type Crossing =
  | {
      kind: "enter";
      junction: Junction;
      connector: Connector;
      signal: Car["signal"];
      signalTicks: number;
      changingLane: boolean;
    }
  | { kind: "leave"; junction: Junction; connector: Connector };

type Heading = Pick<Car, "place" | "laneChange" | "exit">;

const FAR = 1_000_000_000_000;
const LOOKAHEAD_CONNECTORS = 3;
const MAX_CROSSINGS = 4;

function nearerLane({ place, laneChange }: Heading): number | null {
  if (place.kind !== "segment") return null;
  if (laneChange === null) return place.lane;
  return laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS
    ? laneChange.to
    : place.lane;
}

function roomFrom(level: Level, heading: Heading, connectors: number): number {
  const { place } = heading;
  if (place.kind === "connector") {
    const connector = connectorOf(
      junctionOf(level, place.junctionId),
      place.id,
    );
    const onto: Heading = {
      place: {
        kind: "segment",
        id: connector.to,
        lane: connector.toLane,
        pos: 0,
      },
      laneChange: null,
      exit: defaultExit(level, connector.to),
    };
    return connector.length - place.pos + roomFrom(level, onto, connectors);
  }
  const toEnd = segmentOf(level, place.id).length - place.pos;
  const toLaneEnd = roomBeforeLaneEnd(level, heading, toEnd);
  if (toLaneEnd < toEnd) return toLaneEnd;
  const lane = nearerLane(heading);
  if (lane === -1) return FAR;
  const ahead =
    lane === null ? null : connectorAhead(level, place.id, lane, heading.exit);
  if (!ahead) return toEnd;
  if (connectors === 0) return FAR;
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
  };
  return toEnd + roomFrom(level, onto, connectors - 1);
}

export function roomAhead(level: Level, car: Heading): number {
  return Math.min(FAR, roomFrom(level, car, LOOKAHEAD_CONNECTORS));
}

function moved(car: Car, by: number): Car {
  if (by <= 0) return car;
  return { ...car, place: { ...car.place, pos: car.place.pos + by } };
}

function entered(car: Car, { junction, connector }: Ahead): Car {
  const place: Place = {
    kind: "connector",
    id: connector.id,
    junctionId: junction.id,
    pos: 0,
  };
  return { ...car, place, curveFault: null };
}

function left(level: Level, car: Car, connector: Connector): Car {
  return {
    ...car,
    place: {
      kind: "segment",
      id: connector.to,
      lane: connector.toLane,
      pos: 0,
    },
    signal: "off",
    signalTicks: 0,
    exit: defaultExit(level, connector.to),
    curveFault: null,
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
  car: Car,
  distance: number,
): { car: Car; crossings: Crossing[]; voided: boolean } {
  const crossings: Crossing[] = [];
  let next = car;
  let rest = distance;
  for (;;) {
    const { place } = next;
    const spent = crossings.length >= MAX_CROSSINGS;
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
      crossings.push({ kind: "leave", junction, connector });
      continue;
    }
    const room = segmentOf(level, place.id).length - place.pos;
    if (rest <= room || spent) {
      next = moved(next, Math.min(rest, room));
      break;
    }
    const lane = nearerLane(next);
    const ahead =
      lane === null || lane === -1
        ? null
        : connectorAhead(level, place.id, lane, next.exit);
    if (!ahead) {
      next = moved(lane === -1 ? settleAtEnd(next) : next, room);
      break;
    }
    crossings.push({
      kind: "enter",
      ...ahead,
      signal: next.signal,
      signalTicks: next.signalTicks,
      changingLane: next.laneChange !== null,
    });
    rest -= room;
    next = entered(settleAtEnd(next), ahead);
  }
  return { car: next, crossings, voided: ranOffOncoming(level, next) };
}
