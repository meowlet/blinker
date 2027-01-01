import type { Ahead } from "./exits";
import { boxTaken, crossedByCommitted, mustYield } from "./gates";
import { segmentOf, type Level } from "./level";
import { lightAt } from "./lights";
import type { Side } from "./rules";
import type { RunState } from "./run-state";
import { BRAKE_MAX, SIGNAL_MIN_TICKS, YIELD_GAP_TICKS } from "./tuning";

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
};

export const SIGNAL_READY = SIGNAL_MIN_TICKS + 2;
const GAP_SPARE_TICKS = 60;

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
  const gap = YIELD_GAP_TICKS + eta + GAP_SPARE_TICKS;
  return (
    boxTaken(level, junction, connector, npcs, -1) ||
    crossedByCommitted(level, junction, connector, npcs, -1, BRAKE_MAX) ||
    (!habits.noYield && mustYield(level, junction, giving, npcs, -1, gap))
  );
}
