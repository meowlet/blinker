import { frontOn, type Body } from "./collision";
import { walkersAhead } from "./crossings";
import { connectorAhead, type Ahead } from "./exits";
import {
  boxTaken,
  crossedByCommitted,
  mustYield,
  standsFirst,
  type Others,
} from "./gates";
import { segmentOf, type Connector, type Junction, type Level } from "./level";
import { lightAt, watchYellow } from "./lights";
import { paceBefore, slowsBeforeRed } from "./pace";
import { letsOut, ringFull } from "./ring-room";
import { FAR, roomAhead, travel, type Driver, type Hazards } from "./path";
import type { Place, RunState } from "./run-state";
import { spotFree } from "./spawns";
import { capBeforeObstacle, stopDistance } from "./speed";
import {
  ACCEL,
  BRAKE_MAX,
  CAR_LENGTH,
  FOLLOW_GAP,
  NPC_YIELD_GAP_TICKS,
} from "./tuning";

export { mustYield } from "./gates";

type Npc = RunState["npcs"][number];

const FULL_GRIP = 1000;

const IDLE = {
  signal: "off",
  signalTicks: 0,
  laneChange: null,
  laneWish: null,
  brakeTicks: 0,
  speedingTicks: 0,
  curveTicks: 0,
  barredTicks: 0,
  couldStopForCrossing: null,
} as const;

function gapAhead(level: Level, at: Place, others: Others, self: number) {
  let nearest = FAR;
  others.forEach((other, n) => {
    if (!other || n === self) return;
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

function beatsRed(
  { junction, connector }: Ahead,
  driver: Driver,
  toLine: number,
  tick: number,
): boolean {
  const { place, speed } = driver;
  const facing = place.kind === "segment" && place.id === connector.from;
  if (!facing || driver.couldStopOnYellow !== false || speed <= 0) return false;
  const ticks = Math.floor((toLine + speed - 1) / speed);
  return lightAt(junction, connector.from, tick + ticks) !== "red";
}

function facingNoRed(
  junction: Junction,
  connector: Connector,
  tick: number,
): Connector {
  const yieldTo = connector.yieldTo.filter((id) => {
    const from = junction.connectors[id]?.from;
    return from !== undefined && lightAt(junction, from, tick) !== "red";
  });
  return { ...connector, yieldTo };
}

function shut(
  level: Level,
  ahead: Ahead,
  driver: Driver,
  others: Others,
  self: number,
  tick: number,
  brake: number,
  toLine: number,
): boolean {
  const { junction, connector } = ahead;
  const light = lightAt(junction, connector.from, tick);
  if (light === "red") return true;
  if (light === "yellow" && !beatsRed(ahead, driver, toLine, tick)) return true;
  const giving =
    junction.lights === null
      ? connector
      : facingNoRed(junction, connector, tick);
  return (
    boxTaken(level, junction, connector, others, self) ||
    ringFull(level, connector, others, self) ||
    letsOut(level, junction, connector, others, self) ||
    crossedByCommitted(level, junction, connector, others, self, brake) ||
    mustYield(level, junction, giving, others, self, NPC_YIELD_GAP_TICKS) ||
    standsFirst(level, junction, connector, others, self, tick)
  );
}

function fullBrakeTravel(speed: number, brake: number): number {
  const ticks = Math.floor(speed / brake);
  return ticks * speed - (brake * ticks * (ticks + 1)) / 2;
}

function moved(
  level: Level,
  npc: Npc,
  others: Others,
  self: number,
  tick: number,
): Npc | null {
  const spawn = level.traffic[npc.spawn];
  if (!spawn) return null;
  const brake = Math.floor((BRAKE_MAX * level.grip) / FULL_GRIP);
  const wanted = Math.min(spawn.mkmh, npc.speed + ACCEL);
  const driver: Driver = watchYellow(
    level,
    {
      ...IDLE,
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
      return gapAhead(level, place, others, self);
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
): Pick<RunState, "npcs" | "waiting"> {
  const { npcs, waiting } = state;
  const due = level.traffic.some((spawn) => spawn.tick === tick);
  if (npcs.length === 0 && waiting.length === 0 && !due) return state;
  const routed = (npc: Npc): Body => ({
    ...npc,
    exit: level.traffic[npc.spawn]?.exits[npc.exitIndex] ?? null,
  });
  const others: (Body | undefined)[] = [car, ...npcs.map(routed)];
  const next: Npc[] = [];
  npcs.forEach((npc, n) => {
    const after = moved(level, npc, others, n + 1, tick);
    others[n + 1] = after ? routed(after) : undefined;
    if (after) next.push(after);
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
