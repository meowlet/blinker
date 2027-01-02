import { frontOn } from "./collision";
import type { Command, InputEvent } from "./commands";
import { connectorAhead } from "./exits";
import { laneExists } from "./lane-room";
import { segmentOf, type Connector, type Level, type Segment } from "./level";
import { allowedSpeed, limitAt, type Side } from "./rules";
import type { Place, RunState } from "./run-state";
import { controlSpeed } from "./speed";
import {
  brakingLate,
  onYellowTooClose,
  shut,
  sideOf,
  SIGNAL_READY,
  type Habits,
} from "./testing-gate";
import { closedFromBehind, laneToPass } from "./testing-pass";
import { lanesFor, nextOnGuide } from "./testing-route";
import {
  ease,
  entering,
  follow,
  MARGIN,
  safe,
  walkersBy,
  type OnSegment,
} from "./testing-speed";
import { KERB_MAX_SPEED, LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

export type { Habits } from "./testing-gate";

export const LAWFUL: Habits = { lights: true, signals: true, overKmh: 0 };
export const PASSING: Habits = { ...LAWFUL, passes: true };

const BESIDE = metres(25);
const LANE_ROOM = metres(10);
const CRAWL = kmh(10);

function tap(tick: number, command: Command): InputEvent[] {
  return [
    { tick, command, kind: "press" },
    { tick, command, kind: "release" },
  ];
}

function overOn(habits: Habits, segmentId: number): number {
  return kmh(habits.overOn?.[segmentId] ?? habits.overKmh);
}

function curveOver(habits: Habits, road: Segment | undefined): number {
  return kmh(habits.curveOverOn?.[road?.id ?? -1] ?? 0);
}

function turnSpeed(level: Level, connector: Connector, habits: Habits) {
  const ring = [connector.from, connector.to]
    .map((id) => level.segments[id])
    .find((road) => road?.ring);
  return safe(level, connector) + curveOver(habits, ring);
}

function onto(level: Level, segmentId: number, away: number, habits: Habits) {
  const road = level.segments[segmentId];
  const over = overOn(habits, segmentId);
  return entering(level, segmentId, away, over, curveOver(habits, road));
}

type Plan = { cap: number; events: InputEvent[] };

function onRoad(
  level: Level,
  state: RunState,
  place: OnSegment,
  habits: Habits,
): Plan {
  const { car, tick } = state;
  const road = segmentOf(level, place.id);
  const over = overOn(habits, place.id);
  const events: InputEvent[] = [];
  const next = nextOnGuide(level, place.id);
  const atGoal = place.id === level.goal.segmentId;
  const kerb = road.lanes;
  const jumps = habits.jumpsQueueOn?.[place.id];
  const lanes = atGoal
    ? [laneExists(road, kerb, place.pos) ? kerb : kerb - 1]
    : jumps !== undefined
      ? [jumps]
      : lanesFor(level, place.id, place.pos, habits);
  const late = habits.cutsInLateOn?.[place.id];
  const staysFor = metres(late ?? habits.keepsLaneUntilM ?? 0);
  const passing =
    habits.passes && !atGoal ? laneToPass(level, state, place, lanes) : null;
  const want =
    passing ??
    (lanes.includes(place.lane) ||
    (staysFor > 0 && road.length - place.pos > staysFor)
      ? place.lane
      : (lanes.find((lane) => lane < place.lane) ?? lanes[0] ?? place.lane));
  const exits = level.junctions[road.to]?.exits.find(
    (entry) => entry.from === place.id,
  );
  const exit = next === null ? -1 : (exits?.to.indexOf(next) ?? -1);
  if (exit >= 0 && car.exit !== exit)
    events.push(
      ...tap(
        tick,
        car.exit === null || car.exit < exit ? "exitRight" : "exitLeft",
      ),
    );
  const ahead =
    exit >= 0 && place.lane < kerb
      ? connectorAhead(level, place.id, place.lane, exit)
      : null;
  const settled = car.laneChange === null && place.lane === want;
  const turning: Side | null =
    car.laneChange !== null
      ? car.laneChange.to < place.lane
        ? "left"
        : "right"
      : place.lane !== want
        ? want < place.lane
          ? "left"
          : "right"
        : ahead && habits.signals
          ? sideOf(ahead, level)
          : null;
  const shows = habits.signals ? (turning ?? "off") : "off";
  if (car.signal !== shows) {
    const key = shows === "off" ? car.signal : shows;
    events.push(...tap(tick, key === "left" ? "signalLeft" : "signalRight"));
  }
  let room = road.length;
  let free = true;
  if (car.laneChange === null && place.lane !== want && turning !== null) {
    const to = place.lane + (turning === "left" ? -1 : 1);
    const reach = place.pos + car.speed * (LANE_CHANGE_TICKS + 1);
    const boundary = Math.max(place.lane, to);
    const heeded = late === undefined ? road.solid : [];
    const lines = heeded.filter(
      (line) => line.boundary === boundary && place.pos <= line.to,
    );
    const solid = lines.some((line) => line.from <= reach);
    room = Math.min(room, ...lines.map((line) => line.from));
    const taken =
      (habits.passes === true && closedFromBehind(level, state, place, to)) ||
      state.npcs.some((npc) => {
        const front = frontOn(level, { ...place, lane: to }, npc);
        return front !== null && Math.abs(front - place.pos) < BESIDE;
      });
    const shown =
      !habits.signals ||
      (car.signal === turning && car.signalTicks >= SIGNAL_READY);
    free = shown && !taken;
    if (free && !solid && reach <= road.length)
      events.push(...tap(tick, turning === "left" ? "laneLeft" : "laneRight"));
  }
  let cap = limitAt(road, place.pos) + over;
  for (const limit of road.limits)
    if (limit.from > place.pos)
      cap = Math.min(cap, ease(limit.from - place.pos, limit.mkmh + over));
  for (const curve of road.curves)
    if (curve.to >= place.pos)
      cap = Math.min(
        cap,
        ease(
          curve.from - place.pos,
          safe(level, curve) + curveOver(habits, road),
        ),
      );
  cap = Math.min(cap, walkersBy(level, place, car, tick));
  cap = Math.min(cap, follow(level, state, place));
  if (car.laneChange)
    cap = Math.min(
      cap,
      follow(level, state, { ...place, lane: car.laneChange.to }),
    );
  const toLine = road.length - place.pos;
  if (atGoal) {
    const middle = Math.floor((level.goal.from + level.goal.to) / 2);
    const parked = car.laneChange === null && place.lane === kerb;
    cap = Math.min(cap, parked ? ease(middle - place.pos, 0) : KERB_MAX_SPEED);
  } else if (ahead && settled) {
    const turn = turnSpeed(level, ahead.connector, habits);
    const close = onYellowTooClose(level, state, ahead, habits, toLine, turn);
    const slows = close ? brakingLate(toLine, turn) : ease(toLine, turn);
    const { to, length } = ahead.connector;
    cap = Math.min(cap, slows, onto(level, to, toLine + length, habits));
    const eta =
      close?.eta ?? Math.ceil(toLine / Math.max(car.speed, kmh(10))) + 2;
    const heeded = close ? { ...habits, lights: false } : habits;
    const held = shut(level, state, ahead, sideOf(ahead, level), heeded, eta);
    if (held || close?.stops) cap = Math.min(cap, ease(toLine - MARGIN, 0));
  } else if (place.lane < kerb) {
    const left = room - LANE_ROOM - place.pos;
    cap = Math.min(cap, ease(left, free ? CRAWL : 0), ease(toLine - MARGIN, 0));
  }
  return { cap, events };
}

function onConnector(
  level: Level,
  state: RunState,
  place: Extract<Place, { kind: "connector" }>,
  habits: Habits,
): Plan {
  const connector = level.junctions[place.junctionId]?.connectors[place.id];
  if (!connector) return { cap: 0, events: [] };
  const toEnd = connector.length - place.pos;
  const cap = Math.min(
    turnSpeed(level, connector, habits),
    onto(level, connector.to, toEnd, habits),
    follow(level, state, place),
  );
  return { cap, events: [] };
}

export function pilot(
  level: Level,
  state: RunState,
  habits: Habits = LAWFUL,
): InputEvent[] {
  const { car, tick, held } = state;
  const { place } = car;
  const { cap, events } =
    place.kind === "segment"
      ? onRoad(level, state, place, habits)
      : onConnector(level, state, place, habits);
  const choices: Command[][] = [["throttle"], [], ["brake"]];
  const allowed = allowedSpeed(level, place);
  const pedals = choices.find(
    (pressed) => controlSpeed(car, pressed, level.grip, allowed).speed <= cap,
  ) ?? ["brake"];
  for (const command of ["throttle", "brake"] as const) {
    const down = pedals.includes(command);
    if (down !== held.includes(command))
      events.push({ tick, command, kind: down ? "press" : "release" });
  }
  return events;
}
