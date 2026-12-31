import { frontOn, inLane, type Body } from "./collision";
import { connectorAhead, type Ahead } from "./exits";
import { segmentOf, type Connector, type Junction, type Level } from "./level";
import { lightAt } from "./lights";
import { FAR, roomAhead, travel, type Driver, type Hazards } from "./path";
import type { Place, RunState } from "./run-state";
import { capBeforeObstacle, stopDistance } from "./speed";
import { ACCEL, CAR_LENGTH, FOLLOW_GAP, YIELD_GAP_TICKS } from "./tuning";

type Npc = RunState["npcs"][number];

const IDLE = {
  signal: "off",
  signalTicks: 0,
  laneChange: null,
  brakeTicks: 0,
  speedingTicks: 0,
  curveFault: false,
  couldStopOnYellow: null,
} as const;

function arrives(
  level: Level,
  junction: Junction,
  yieldTo: readonly number[],
  other: Body,
): boolean {
  const { place, speed } = other;
  if (place.kind !== "segment" || speed <= 0) return false;
  const road = level.segments[place.id];
  if (!road || road.to !== junction.id) return false;
  if (road.length - place.pos > speed * YIELD_GAP_TICKS) return false;
  return junction.connectors.some(
    (connector) =>
      connector.from === place.id &&
      yieldTo.includes(connector.id) &&
      inLane(other, connector.fromLane),
  );
}

export function mustYield(
  level: Level,
  junction: Junction,
  connector: Connector,
  others: readonly Body[],
  self = -1,
): boolean {
  const { yieldTo } = connector;
  if (yieldTo.length === 0) return false;
  return others.some((other, n) => {
    if (n === self) return false;
    const { place } = other;
    if (place.kind === "connector")
      return place.junctionId === junction.id && yieldTo.includes(place.id);
    return arrives(level, junction, yieldTo, other);
  });
}

function boxTaken(
  junction: Junction,
  connector: Connector,
  others: readonly Body[],
  self: number,
): boolean {
  return others.some(({ place }, n) => {
    if (n === self || place.kind !== "connector") return false;
    if (place.junctionId !== junction.id || place.id === connector.id)
      return false;
    if (connector.conflicts.includes(place.id)) return true;
    const beside = junction.connectors[place.id];
    return (
      beside?.from === connector.from && beside.fromLane === connector.fromLane
    );
  });
}

function gapAhead(
  level: Level,
  at: Place,
  others: readonly Body[],
  self: number,
): number {
  let nearest = FAR;
  others.forEach((other, n) => {
    if (n === self) return;
    const front = frontOn(level, at, other);
    if (front === null || front < at.pos) return;
    if (front === at.pos && n > self) return;
    nearest = Math.min(nearest, front - CAR_LENGTH - FOLLOW_GAP - at.pos);
  });
  return nearest;
}

function atRouteEnd(level: Level, { place, exit }: Driver): boolean {
  if (place.kind !== "segment") return false;
  if (place.pos < segmentOf(level, place.id).length) return false;
  return connectorAhead(level, place.id, place.lane, exit) === null;
}

function moved(
  level: Level,
  npc: Npc,
  bodies: readonly Body[],
  self: number,
  tick: number,
): Npc | null {
  const spawn = level.traffic[npc.spawn];
  if (!spawn) return null;
  const target = Math.min(spawn.mkmh, npc.speed + ACCEL);
  const toStop = stopDistance(target, level.grip);
  const hazards: Hazards = {
    blockedIn: (place) => gapAhead(level, place, bodies, self),
    closed({ junction, connector }: Ahead, toLine) {
      const light = lightAt(junction, connector.from, tick);
      if (light === "red" || (light === "yellow" && toStop <= toLine))
        return true;
      if (boxTaken(junction, connector, bodies, self)) return true;
      return mustYield(level, junction, connector, bodies, self);
    },
  };
  const driver: Driver = {
    ...IDLE,
    place: npc.place,
    speed: target,
    exit: spawn.exits[npc.exitIndex] ?? null,
    route: { exits: spawn.exits, used: npc.exitIndex },
  };
  const reach = Math.max(target, toStop + 1) + CAR_LENGTH + FOLLOW_GAP;
  const room = Math.max(0, roomAhead(level, driver, reach, hazards));
  const speed = capBeforeObstacle(target, room, level.grip);
  const { car } = travel(level, { ...driver, speed }, Math.min(speed, room));
  if (atRouteEnd(level, car)) return null;
  if (speed === npc.speed && car.place === npc.place) return npc;
  return {
    place: car.place,
    speed,
    spawn: npc.spawn,
    exitIndex: car.route?.used ?? npc.exitIndex,
  };
}

export function moveTraffic(
  level: Level,
  npcs: RunState["npcs"],
  car: Body,
  tick: number,
): RunState["npcs"] {
  const due = level.traffic.some((spawn) => spawn.tick === tick);
  if (npcs.length === 0 && !due) return npcs;
  const bodies: Body[] = [car, ...npcs];
  const next: Npc[] = [];
  npcs.forEach((npc, n) => {
    const after = moved(level, npc, bodies, n + 1, tick);
    if (!after) return;
    bodies[n + 1] = after;
    next.push(after);
  });
  if (!due) return next;
  level.traffic.forEach((spawn, index) => {
    if (spawn.tick !== tick) return;
    const { segmentId: id, lane, pos } = spawn;
    next.push({
      place: { kind: "segment", id, lane, pos },
      speed: 0,
      spawn: index,
      exitIndex: 0,
    });
  });
  return next;
}
