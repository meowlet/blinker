import type { Ahead } from "./exits";
import {
  boxTaken,
  crossedByCommitted,
  mustYield,
  signalsAway,
  standsFirst,
  type Others,
} from "./gates";
import { segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
import type { Side } from "./rules";
import type { RunState } from "./run-state";
import { controlSpeed } from "./speed";
import { MARGIN } from "./testing-speed";
import { withExits } from "./traffic";
import {
  BRAKE_MAX,
  BRAKE_MIN,
  SIGNAL_MIN_TICKS,
  YIELD_GAP_TICKS,
} from "./tuning";

export type Habits = {
  lights: boolean;
  signals: boolean;
  overKmh: number;
  ignoresLightsAt?: readonly number[];
  overOn?: Readonly<Record<number, number>>;
  curveOverOn?: Readonly<Record<number, number>>;
  noYield?: boolean;
  keepsLaneUntilM?: number;
  jumpsQueueOn?: Readonly<Record<number, number>>;
  trustsSignals?: boolean;
  passes?: boolean;
  cutsInLateOn?: Readonly<Record<number, number>>;
  keepsLeftUntilM?: number;
};

export const SIGNAL_READY = SIGNAL_MIN_TICKS + 2;
const GAP_SPARE_TICKS = 60;
const LATE_SPARE_TICKS = 6;
const SPENT = 3600;
const REACTION_TICKS = 30;

export function sideOf(
  { junction, connector }: Ahead,
  level: Level,
): Side | null {
  const { turn } = connector;
  if (junction.roundabout) {
    if (!segmentOf(level, connector.from).ring) return "left";
    return turn === "right" ? "right" : null;
  }
  if (turn === "straight") return null;
  return turn === "right" ? "right" : "left";
}

function heeds(habits: Habits, ahead: Ahead): boolean {
  return habits.lights && !habits.ignoresLightsAt?.includes(ahead.junction.id);
}

export function brakingLate(distance: number, end: number): number {
  if (distance <= 0) return end;
  return Math.floor(Math.sqrt(end * end + 2 * BRAKE_MIN * distance));
}

function ticksBrakingLate(speed: number, toLine: number, end: number) {
  let left = toLine;
  let ticks = 0;
  while (left > 0 && ticks < SPENT) {
    left -= Math.max(1, Math.min(speed, brakingLate(left, end)));
    ticks++;
  }
  return ticks;
}

function stopsWithin(level: Level, speed: number, room: number): boolean {
  let car = { speed, brakeTicks: 0 };
  let left = room;
  while (car.speed > 0 && left >= 0) {
    car = controlSpeed(car, ["brake"], level.grip);
    left -= car.speed;
  }
  return left >= 0;
}

export function onYellowTooClose(
  level: Level,
  state: RunState,
  ahead: Ahead,
  habits: Habits,
  toLine: number,
  turn: number,
): { eta: number; stops: boolean } | null {
  const { junction, connector } = ahead;
  const { car, tick } = state;
  const caught =
    heeds(habits, ahead) &&
    car.couldStopOnYellow === false &&
    lightAt(junction, connector.from, tick) === "yellow";
  if (!caught) return null;
  const eta = ticksBrakingLate(car.speed, toLine, turn) + LATE_SPARE_TICKS;
  const red = lightAt(junction, connector.from, tick + eta) === "red";
  return { eta, stops: red && stopsWithin(level, car.speed, toLine - MARGIN) };
}

function unless(
  level: Level,
  state: RunState,
  { junction }: Ahead,
  across: readonly number[],
): Others {
  return withExits(level, state.npcs).map((npc) =>
    npc && signalsAway(level, junction, across, npc, REACTION_TICKS)
      ? undefined
      : npc,
  );
}

export function shut(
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
  const heeded = heeds(habits, ahead);
  if (heeded && light === "red") return true;
  if (heeded && light === "yellow" && car.couldStopOnYellow !== false)
    return true;
  if (heeded && lightAt(junction, connector.from, tick + eta) === "red")
    return true;
  const shown = car.signal === side && car.signalTicks >= SIGNAL_READY;
  if (habits.signals && side !== null && !shown) return true;
  const open = connector.yieldTo.filter((id) => {
    const from = junction.connectors[id]?.from;
    if (from === undefined) return false;
    return [tick, tick + eta].some(
      (at) => lightAt(junction, from, at) !== "red",
    );
  });
  const giving = { ...connector, yieldTo: open };
  const gap = YIELD_GAP_TICKS + eta + GAP_SPARE_TICKS;
  const across = unless(level, state, ahead, connector.conflicts);
  const coming = habits.trustsSignals
    ? unless(level, state, ahead, connector.yieldTo)
    : npcs;
  const launching =
    !heeded && standsFirst(level, junction, connector, npcs, -1, tick + eta);
  const inside = npcs.some(
    ({ place }) =>
      place.kind === "connector" &&
      place.junctionId === junction.id &&
      connector.yieldTo.includes(place.id),
  );
  return (
    boxTaken(level, junction, connector, npcs, -1) ||
    crossedByCommitted(level, junction, connector, across, -1, BRAKE_MAX) ||
    (!habits.noYield &&
      (inside ||
        launching ||
        mustYield(level, junction, giving, coming, -1, gap)))
  );
}
