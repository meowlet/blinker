import { frontOn } from "@/game/sim/collision";
import { segmentOf, type Level } from "@/game/sim/level";
import type { RunState } from "@/game/sim/run-state";
import { pilot, type Habits } from "@/game/sim/testing-pilot";
import {
  fly,
  lanesOfTurn,
  solidBefore,
  type Flight,
} from "@/game/sim/testing-route";
import { metres } from "@/game/sim/units";

import { legOf, type Leg } from "./testing-density";

export type LeftSpell = { leg: Leg; ticks: number };
export type LaneRun = {
  flight: Flight;
  changes: number;
  leftShare: Record<Leg, number>;
  leftWhileRightFree: LeftSpell[];
};

const BEHIND = metres(25);
const AHEAD = metres(40);
const AHEAD_TICKS = 240;
const TURN_NEAR = metres(100);

function rightFree(level: Level, state: RunState): boolean {
  const { place, laneChange, speed } = state.car;
  if (place.kind !== "segment" || laneChange) return false;
  if (place.id === level.goal.segmentId) return false;
  const road = segmentOf(level, place.id);
  const right = place.lane + 1;
  if (right >= road.lanes || road.laneEnds.some((end) => end.lane === right))
    return false;
  const turn = lanesOfTurn(level, place.id);
  const line = solidBefore(road, right, Math.min(...turn));
  const needed = !turn.includes(right) && place.pos >= line - TURN_NEAR;
  if (needed) return false;
  const reach = Math.max(AHEAD, speed * AHEAD_TICKS);
  return !state.npcs.some((npc) => {
    const front = frontOn(level, { ...place, lane: right }, npc);
    return (
      front !== null && front > place.pos - BEHIND && front < place.pos + reach
    );
  });
}

export function laneRun(level: Level, habits: Habits): LaneRun {
  const none = () => ({ all: 0, left: 0 });
  const ticks: Record<Leg, { all: number; left: number }> = {
    depot: none(),
    avenue: none(),
    merge: none(),
    ring: none(),
    highway: none(),
    bend: none(),
    "major-w": none(),
    delivery: none(),
  };
  const leftWhileRightFree: LeftSpell[] = [];
  let spell: LeftSpell | null = null;
  let changes = 0;
  let changing = false;
  const close = () => {
    if (spell) leftWhileRightFree.push(spell);
    spell = null;
  };
  const flight = fly(level, (state) => {
    const { place, laneChange } = state.car;
    if (place.kind === "segment") {
      const leg = legOf(level, place.id);
      ticks[leg].all += 1;
      if (place.lane === 0 && segmentOf(level, place.id).lanes > 1)
        ticks[leg].left += 1;
      if (rightFree(level, state) && (spell === null || spell.leg === leg))
        spell = { leg, ticks: (spell?.ticks ?? 0) + 1 };
      else close();
      if (laneChange && !changing) changes += 1;
    }
    changing = laneChange !== null;
    return pilot(level, state, habits);
  });
  close();
  const share = ({ all, left }: { all: number; left: number }) =>
    all > 0 ? left / all : 0;
  const leftShare: Record<Leg, number> = {
    depot: share(ticks.depot),
    avenue: share(ticks.avenue),
    merge: share(ticks.merge),
    ring: share(ticks.ring),
    highway: share(ticks.highway),
    bend: share(ticks.bend),
    "major-w": share(ticks["major-w"]),
    delivery: share(ticks.delivery),
  };
  return { flight, changes, leftShare, leftWhileRightFree };
}
