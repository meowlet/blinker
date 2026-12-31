import { frontOn } from "./collision";
import type { Command, InputEvent } from "./commands";
import { connectorAhead, type Ahead } from "./exits";
import { boxTaken, crossedByCommitted, mustYield } from "./gates";
import { laneExists } from "./lane-room";
import { segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
import { limitAt, type Side } from "./rules";
import type { Place, RunState } from "./run-state";
import { controlSpeed } from "./speed";
import { lanesToTake, nextOnGuide } from "./testing-route";
import {
  ease,
  entering,
  follow,
  MARGIN,
  safe,
  walkersBy,
  type OnSegment,
} from "./testing-speed";
import {
  BRAKE_MAX,
  KERB_MAX_SPEED,
  LANE_CHANGE_TICKS,
  SIGNAL_MIN_TICKS,
} from "./tuning";
import { kmh, metres } from "./units";

export type Habits = {
  lights: boolean;
  signals: boolean;
  overKmh: number;
  ignoresLightsAt?: readonly number[];
};

export const LAWFUL: Habits = { lights: true, signals: true, overKmh: 0 };

const SIGNAL_READY = SIGNAL_MIN_TICKS + 2;
const GAP_TICKS = 360;
const BESIDE = metres(25);

function tap(tick: number, command: Command): InputEvent[] {
  return [
    { tick, command, kind: "press" },
    { tick, command, kind: "release" },
  ];
}

function sideOf({ junction, connector }: Ahead, level: Level): Side | null {
  const { turn } = connector;
  if (junction.roundabout) {
    if (!segmentOf(level, connector.from).ring) return "left";
    return turn === "right" ? "right" : null;
  }
  if (turn === "straight") return null;
  return turn === "right" ? "right" : "left";
}

function shut(
  level: Level,
  state: RunState,
  ahead: Ahead,
  side: Side | null,
  habits: Habits,
  eta: number,
): boolean {
  const { junction, connector } = ahead;
  const { car, npcs, tick } = state;
  const light = lightAt(junction, connector.from, tick);
  const heeds = habits.lights && !habits.ignoresLightsAt?.includes(junction.id);
  if (heeds && light === "red") return true;
  if (heeds && light === "yellow" && car.couldStopOnYellow !== false)
    return true;
  if (heeds && lightAt(junction, connector.from, tick + eta) === "red")
    return true;
  const shown = car.signal === side && car.signalTicks >= SIGNAL_READY;
  if (habits.signals && side !== null && !shown) return true;
  const open = connector.yieldTo.filter((id) => {
    const from = junction.connectors[id]?.from;
    return from !== undefined && lightAt(junction, from, tick) !== "red";
  });
  const giving = { ...connector, yieldTo: open };
  return (
    boxTaken(level, junction, connector, npcs, -1) ||
    crossedByCommitted(level, junction, connector, npcs, -1, BRAKE_MAX) ||
    mustYield(level, junction, giving, npcs, -1, GAP_TICKS)
  );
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
  const over = kmh(habits.overKmh);
  const events: InputEvent[] = [];
  const next = nextOnGuide(level, place.id);
  const atGoal = place.id === level.goal.segmentId;
  const kerb = road.lanes;
  const lanes = atGoal
    ? [laneExists(road, kerb, place.pos) ? kerb : kerb - 1]
    : lanesToTake(level, place.id);
  const want = lanes.includes(place.lane)
    ? place.lane
    : (lanes.find((lane) => lane < place.lane) ?? lanes[0] ?? place.lane);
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
  if (car.laneChange === null && place.lane !== want && turning !== null) {
    const to = place.lane + (turning === "left" ? -1 : 1);
    const reach = place.pos + car.speed * (LANE_CHANGE_TICKS + 1);
    const boundary = Math.max(place.lane, to);
    const solid = road.solid.some(
      (line) =>
        line.boundary === boundary &&
        line.from <= reach &&
        place.pos <= line.to,
    );
    const taken = state.npcs.some((npc) => {
      const front = frontOn(level, { ...place, lane: to }, npc);
      return front !== null && Math.abs(front - place.pos) < BESIDE;
    });
    const shown =
      !habits.signals ||
      (car.signal === turning && car.signalTicks >= SIGNAL_READY);
    if (shown && !solid && !taken && reach <= road.length)
      events.push(...tap(tick, turning === "left" ? "laneLeft" : "laneRight"));
  }
  let cap = limitAt(road, place.pos) + over;
  for (const limit of road.limits)
    if (limit.from > place.pos)
      cap = Math.min(cap, ease(limit.from - place.pos, limit.mkmh + over));
  for (const curve of road.curves)
    if (curve.to >= place.pos)
      cap = Math.min(cap, ease(curve.from - place.pos, safe(level, curve)));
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
    cap = Math.min(cap, ease(toLine, safe(level, ahead.connector)));
    const { to, length } = ahead.connector;
    cap = Math.min(cap, entering(level, to, toLine + length, over));
    const eta = Math.ceil(toLine / Math.max(car.speed, kmh(10))) + 2;
    if (shut(level, state, ahead, sideOf(ahead, level), habits, eta))
      cap = Math.min(cap, ease(toLine - MARGIN, 0));
  } else if (place.lane < kerb) cap = Math.min(cap, ease(toLine - MARGIN, 0));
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
    safe(level, connector),
    entering(level, connector.to, toEnd, kmh(habits.overKmh)),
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
  const pedals = choices.find(
    (pressed) => controlSpeed(car, pressed, level.grip).speed <= cap,
  ) ?? ["brake"];
  for (const command of ["throttle", "brake"] as const) {
    const down = pedals.includes(command);
    if (down !== held.includes(command))
      events.push({ tick, command, kind: down ? "press" : "release" });
  }
  return events;
}
