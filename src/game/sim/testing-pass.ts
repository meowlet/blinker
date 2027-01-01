import { brakingRoom, CLEAR_AHEAD_TICKS, CLEAR_ROOM } from "@/game/lane-clear";

import { frontOn } from "./collision";
import { laneExists } from "./lane-room";
import { segmentOf, type Connector, type Level, type Segment } from "./level";
import { limitAt } from "./rules";
import type { RunState } from "./run-state";
import { SIGNAL_READY } from "./testing-gate";
import type { OnSegment } from "./testing-speed";
import { CAR_LENGTH, LANE_CHANGE_TICKS } from "./tuning";
import { kmh, metres } from "./units";

export const HELD_WITHIN = metres(40);
export const SLOWER_BY = kmh(10);
const BESIDE = metres(25);
const STAYS_OUT_FOR = metres(120);
const BACK_ROOM = metres(30);
const CHANGE_TICKS = SIGNAL_READY + LANE_CHANGE_TICKS;

export type Pass = { held: boolean; boxedIn: boolean; lane: number | null };

type Other = { front: number; speed: number };

const NONE: Pass = { held: false, boxedIn: false, lane: null };

function arriving(
  level: Level,
  road: Segment,
  lane: number,
  { place }: RunState["npcs"][number],
): number | null {
  const joins = (link: Connector | undefined): link is Connector =>
    link?.to === road.id && link.toLane === lane;
  if (place.kind === "connector") {
    const link = level.junctions[place.junctionId]?.connectors[place.id];
    return joins(link) ? place.pos - link.length : null;
  }
  const from = level.segments[place.id];
  const link = level.junctions[from?.to ?? -1]?.connectors.find(
    (one) => one.from === place.id && one.fromLane === place.lane && joins(one),
  );
  return from && link ? place.pos - from.length - link.length : null;
}

function othersIn(
  level: Level,
  state: RunState,
  place: OnSegment,
  lane: number,
  aheadOnly = false,
): Other[] {
  const road = segmentOf(level, place.id);
  return state.npcs.flatMap((npc) => {
    const front =
      frontOn(level, { ...place, lane }, npc) ??
      (aheadOnly ? null : arriving(level, road, lane, npc));
    return front === null ? [] : [{ front, speed: npc.speed }];
  });
}

function backBy(road: Segment, pos: number, lane: number, to: number): number {
  const boundary = Math.max(lane, to);
  let end = road.length;
  for (const line of road.solid)
    if (line.boundary === boundary && line.to >= pos)
      end = Math.min(end, line.from);
  for (const gone of road.laneEnds)
    if (gone.lane === lane || gone.lane === to) end = Math.min(end, gone.at);
  return end;
}

function roadToGain(
  limit: number,
  pos: number,
  slow: Other,
  leaves: boolean,
): number {
  const gain = slow.front - pos + BESIDE + CAR_LENGTH;
  const ticks = Math.ceil(gain / (limit - slow.speed)) + CHANGE_TICKS;
  const behind = leaves ? CHANGE_TICKS * slow.speed : 0;
  return behind + ticks * limit + BACK_ROOM;
}

function closesFromBehind(pos: number, speed: number, other: Other): boolean {
  if (other.front >= pos) return false;
  const gap = pos - CAR_LENGTH - other.front;
  const closing = Math.max(0, other.speed - speed);
  const room = brakingRoom(other.speed, speed) + closing * CLEAR_AHEAD_TICKS;
  return gap < room + CLEAR_ROOM;
}

export function closedFromBehind(
  level: Level,
  state: RunState,
  place: OnSegment,
  lane: number,
): boolean {
  return othersIn(level, state, place, lane).some((other) =>
    closesFromBehind(place.pos, state.car.speed, other),
  );
}

function leaderOf(pos: number, slowest: number, others: Other[]) {
  return others
    .filter(
      ({ front, speed }) =>
        front >= pos && front - pos < HELD_WITHIN && speed <= slowest,
    )
    .toSorted((one, two) => one.front - two.front)[0];
}

export function passOf(
  level: Level,
  state: RunState,
  place: OnSegment,
  lanes: readonly number[],
): Pass {
  const { car } = state;
  const road = segmentOf(level, place.id);
  if (road.ring || car.laneChange !== null || lanes.length === 0) return NONE;
  const { pos, lane } = place;
  const limit = limitAt(road, pos);
  const slowest = limit - SLOWER_BY;
  const own = othersIn(level, state, place, lane, true);
  const leader = leaderOf(pos, slowest, own);
  const held = leader !== undefined;
  if (!lanes.includes(lane)) {
    const home = lanes.find((wanted) => wanted < lane) ?? lanes[0] ?? lane;
    const to = home < lane ? lane - 1 : lane + 1;
    const there = othersIn(level, state, place, to);
    const slow = there
      .filter(
        ({ front, speed }) =>
          speed <= slowest &&
          front > pos - BESIDE &&
          front - pos < STAYS_OUT_FOR,
      )
      .toSorted((one, two) => two.front - one.front)[0];
    const closing = there.some((other) =>
      closesFromBehind(pos, car.speed, other),
    );
    if (!slow && !closing) return NONE;
    const left = backBy(road, pos, lane, to) - pos;
    const needed = slow ? roadToGain(limit, pos, slow, false) : BACK_ROOM;
    const stays = left >= needed;
    return { held, boxedIn: held, lane: stays ? lane : null };
  }
  if (!leader) return NONE;
  let boxedIn = false;
  for (const to of [lane - 1, lane + 1]) {
    if (to < 0 || to >= road.lanes || !laneExists(road, to, pos)) continue;
    const left = backBy(road, pos, lane, to) - pos;
    if (left < roadToGain(limit, pos, leader, true)) continue;
    const there = othersIn(level, state, place, to);
    const taken = there.some(
      (other) =>
        Math.abs(other.front - pos) < BESIDE ||
        closesFromBehind(pos, car.speed, other),
    );
    if (taken || leaderOf(pos, leader.speed, there)) boxedIn = true;
    else return { held, boxedIn: false, lane: to };
  }
  return { held, boxedIn, lane: null };
}

export function laneToPass(
  level: Level,
  state: RunState,
  place: OnSegment,
  lanes: readonly number[],
): number | null {
  return passOf(level, state, place, lanes).lane;
}
