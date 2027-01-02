import type { Body } from "./collision";
import { walkersAhead } from "./crossings";
import { connectorAhead } from "./exits";
import type { Others } from "./gates";
import { segmentOf, type Level } from "./level";
import { watchYellow } from "./lights";
import { gapAhead, steerNpc } from "./npc-lanes";
import { paceBefore, slowsBeforeRed } from "./pace";
import { FAR, roomAhead, travel, type Driver, type Hazards } from "./path";
import type { Npc, Place, RunState } from "./run-state";
import { spotFree } from "./spawns";
import { capBeforeObstacle, stopDistance } from "./speed";
import { shut } from "./traffic-gate";
import { ACCEL, BRAKE_MAX, CAR_LENGTH, FOLLOW_GAP } from "./tuning";

export { mustYield } from "./gates";

const FULL_GRIP = 1000;

const IDLE = {
  signal: "off",
  signalTicks: 0,
  laneWish: null,
  brakeTicks: 0,
  speedingTicks: 0,
  curveTicks: 0,
  barredTicks: 0,
  couldStopForCrossing: null,
} as const;

function atRouteEnd(level: Level, { place, exit }: Driver): boolean {
  if (place.kind !== "segment") return false;
  if (place.pos < segmentOf(level, place.id).length) return false;
  return connectorAhead(level, place.id, place.lane, exit) === null;
}

function fullBrakeTravel(speed: number, brake: number): number {
  const ticks = Math.floor(speed / brake);
  return ticks * speed - (brake * ticks * (ticks + 1)) / 2;
}

type Near = number[][];

export type Lookup = (...looked: Parameters<typeof gapAhead>) => void;

function junctionsBy(level: Level, body: Body | undefined): [number, number] {
  if (!body) return [-1, -1];
  const { place } = body;
  if (place.kind === "connector") return [place.junctionId, place.junctionId];
  const road = level.segments[place.id];
  return road ? [road.from, road.to] : [-1, -1];
}

function listed(near: Near, junction: number, n: number, on: boolean): void {
  if (junction < 0) return;
  const list = (near[junction] ??= []);
  const at = list.indexOf(n);
  if (on === at >= 0) return;
  if (!on) list.splice(at, 1);
  else {
    const after = list.findIndex((other) => other > n);
    list.splice(after < 0 ? list.length : after, 0, n);
  }
}

function placed(
  level: Level,
  near: Near,
  n: number,
  was: Body | undefined,
  now: Body | undefined,
): void {
  const [from, to] = junctionsBy(level, was);
  const [nextFrom, nextTo] = junctionsBy(level, now);
  if (from === nextFrom && to === nextTo) return;
  listed(near, from, n, false);
  listed(near, to, n, false);
  listed(near, nextFrom, n, true);
  listed(near, nextTo, n, true);
}

function nearTo(level: Level, at: Place, near: Near): number[] | null {
  if (at.kind === "connector") {
    const junction = level.junctions[at.junctionId];
    const onto = level.segments[junction?.connectors[at.id]?.to ?? -1];
    return onto?.from === at.junctionId ? (near[at.junctionId] ?? []) : null;
  }
  const road = level.segments[at.id];
  if (!road || level.junctions[road.to]?.id !== road.to) return null;
  const facing =
    road.oppositeId === null ? road : level.segments[road.oppositeId];
  const met = facing?.from === road.to || facing?.to === road.to;
  return met ? (near[road.to] ?? []) : null;
}

function moved(
  level: Level,
  was: Npc,
  others: Others,
  self: number,
  tick: number,
  near: Near,
  seen: Lookup | undefined,
): Npc | null {
  const spawn = level.traffic[was.spawn];
  if (!spawn) return null;
  const npc = steerNpc(level, was, others, self);
  const brake = Math.floor((BRAKE_MAX * level.grip) / FULL_GRIP);
  const wanted = Math.min(spawn.mkmh, npc.speed + ACCEL);
  const driver: Driver = watchYellow(
    level,
    {
      ...IDLE,
      laneChange: npc.laneChange,
      place: npc.place,
      speed: npc.speed,
      via: npc.via,
      exit: spawn.exits[npc.exitIndex] ?? null,
      couldStopOnYellow: npc.couldStopOnYellow,
      route: { exits: spawn.exits, used: npc.exitIndex },
    },
    tick,
  );
  const slows =
    driver.couldStopOnYellow !== false ||
    slowsBeforeRed(level, npc.place, npc.speed, driver.exit, tick);
  let gate = FAR;
  let pace = wanted;
  const hazards: Hazards = {
    blockedIn(place, gone) {
      const before = paceBefore(level, place, gone);
      pace = Math.min(pace, slows ? before : Math.max(npc.speed, before));
      const walkers = walkersAhead(level, place, tick);
      if (walkers !== null) gate = Math.min(gate, gone + walkers);
      const among = nearTo(level, place, near);
      seen?.(level, npc, place, others, self, among);
      return gapAhead(level, npc, place, others, self, among);
    },
    closed(ahead, toLine) {
      if (
        gate === FAR &&
        shut(level, ahead, driver, others, self, tick, brake, toLine)
      )
        gate = toLine;
      return false;
    },
  };
  const toStop = stopDistance(wanted, level.grip);
  const reach = Math.max(wanted, toStop + 1) + CAR_LENGTH + FOLLOW_GAP;
  const room = Math.max(0, roomAhead(level, driver, reach, hazards));
  const hard = npc.speed - brake;
  const target = Math.min(wanted, Math.max(pace, hard));
  const heeded =
    hard <= Math.max(capBeforeObstacle(target, gate, level.grip), brake) ||
    fullBrakeTravel(npc.speed, brake) <= gate;
  const limit = heeded ? Math.min(room, gate) : room;
  const easing = capBeforeObstacle(target, limit, level.grip);
  const eased = Math.max(easing, Math.min(target, hard));
  const abrupt = eased > limit && hard > brake;
  const overruns = abrupt && fullBrakeTravel(npc.speed, brake) > limit;
  const distance = overruns ? eased : Math.min(eased, limit);
  const speed = abrupt && !overruns ? distance : eased;
  const { car } = travel(level, { ...driver, speed }, distance);
  if (atRouteEnd(level, car)) return null;
  const same =
    npc === was &&
    speed === npc.speed &&
    car.place === npc.place &&
    car.couldStopOnYellow === npc.couldStopOnYellow;
  if (same) return npc;
  return {
    place: car.place,
    speed,
    via: car.via,
    spawn: npc.spawn,
    exitIndex: car.route?.used ?? npc.exitIndex,
    couldStopOnYellow: car.couldStopOnYellow,
    laneChange: car.laneChange,
    laneIntent: car.laneChange === npc.laneChange ? npc.laneIntent : null,
    laneRest: npc.laneRest,
  };
}

export function withExits(level: Level, npcs: RunState["npcs"]): Others {
  return npcs.map((npc) => ({
    ...npc,
    exit: level.traffic[npc.spawn]?.exits[npc.exitIndex] ?? null,
  }));
}

export function moveTraffic(
  level: Level,
  state: Pick<RunState, "npcs" | "waiting">,
  car: Body,
  tick: number,
  seen?: Lookup,
): Pick<RunState, "npcs" | "waiting"> {
  const { npcs, waiting } = state;
  const due = level.traffic.some((spawn) => spawn.tick === tick);
  if (npcs.length === 0 && waiting.length === 0 && !due) return state;
  const routed = (npc: Npc): Body => ({
    ...npc,
    exit: level.traffic[npc.spawn]?.exits[npc.exitIndex] ?? null,
  });
  const others: (Body | undefined)[] = [car, ...npcs.map(routed)];
  const near: Near = [];
  others.forEach((body, n) => placed(level, near, n, undefined, body));
  const next: Npc[] = [];
  npcs.forEach((npc, n) => {
    const after = moved(level, npc, others, n + 1, tick, near, seen);
    if (after) next.push(after);
    if (after === npc) return;
    const body = after ? routed(after) : undefined;
    placed(level, near, n + 1, others[n + 1], body);
    others[n + 1] = body;
  });
  if (waiting.length === 0 && !due) return { npcs: next, waiting };
  const held: number[] = [];
  const present: Body[] = [car, ...next.map(routed)];
  const appear = (index: number) => {
    const spawn = level.traffic[index];
    if (!spawn) return;
    const { segmentId: id, lane, pos } = spawn;
    const place: Place = { kind: "segment", id, lane, pos };
    if (!spotFree(level, place, spawn.mkmh, present)) {
      held.push(index);
      return;
    }
    const npc: Npc = {
      place,
      speed: 0,
      via: null,
      spawn: index,
      exitIndex: 0,
      couldStopOnYellow: null,
      laneChange: null,
      laneIntent: null,
      laneRest: 0,
    };
    next.push(npc);
    present.push(npc);
  };
  waiting.forEach(appear);
  level.traffic.forEach((spawn, index) => {
    if (spawn.tick === tick) appear(index);
  });
  const none = waiting.length === 0 ? waiting : [];
  return { npcs: next, waiting: held.length > 0 ? held : none };
}
