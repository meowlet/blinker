import { frontOn, inLane, type Body } from "./collision";
import type { Others } from "./gates";
import { endOfLane } from "./lane-room";
import { solidInChange } from "./lane-wish";
import { segmentOf, type Level, type Segment } from "./level";
import { paceBefore } from "./pace";
import { FAR } from "./path";
import { limitAt } from "./rules";
import type { Npc, Place } from "./run-state";
import { spotFree } from "./spawns";
import { stopDistance } from "./speed";
import {
  CAR_LENGTH,
  FOLLOW_GAP,
  LANE_CHANGE_TICKS,
  NPC_HELD_UNDER,
  NPC_LANE_END_CLEAR,
  NPC_LANE_MIN_SPEED,
  NPC_LANE_REST_TICKS,
  NPC_LANE_SIGNAL_TICKS,
  NPC_LANE_WAIT_TICKS,
  NPC_LEFT_LANE_MIN_CRUISE,
} from "./tuning";

type Leader = { gap: number; speed: number };
type OnSegment = Extract<Place, { kind: "segment" }>;

export function leaderIn(
  level: Level,
  at: Place,
  others: Others,
  self: number,
  among: readonly number[] | null = null,
): Leader | null {
  const count = among === null ? others.length : among.length;
  let leader: Leader | null = null;
  for (let index = 0; index < count; index++) {
    const n = among === null ? index : (among[index] ?? -1);
    const other = others[n];
    if (!other || n === self) continue;
    const front = frontOn(level, at, other);
    if (front === null || front < at.pos) continue;
    if (front === at.pos && n > self) continue;
    const gap = front - CAR_LENGTH - FOLLOW_GAP - at.pos;
    if (leader === null || gap < leader.gap)
      leader = { gap, speed: other.speed };
  }
  return leader;
}

export function gapAhead(
  level: Level,
  npc: Pick<Npc, "place" | "laneChange">,
  at: Place,
  others: Others,
  self: number,
  among: readonly number[] | null = null,
): number {
  const own = leaderIn(level, at, others, self, among)?.gap ?? FAR;
  const { place, laneChange } = npc;
  const changing =
    laneChange !== null &&
    at.kind === "segment" &&
    place.kind === "segment" &&
    at.id === place.id;
  if (!changing) return own;
  const lane = at.lane === laneChange.to ? place.lane : laneChange.to;
  const beside =
    leaderIn(level, { ...at, lane }, others, self, among)?.gap ?? FAR;
  return Math.min(own, beside);
}

export function routeHolds(
  level: Level,
  segmentId: number,
  lane: number,
  exits: readonly number[],
  used: number,
): boolean {
  let id = segmentId;
  let from = lane;
  for (let n = used; n < exits.length; n++) {
    const junction = level.junctions[segmentOf(level, id).to];
    const ways = junction?.exits.find((entry) => entry.from === id);
    const to = ways?.to[exits[n] ?? -1];
    if (!junction || to === undefined) return true;
    const onward = junction.connectors.find(
      (c) => c.from === id && c.fromLane === from && c.to === to && c.legal,
    );
    if (!onward) return false;
    id = onward.to;
    from = onward.toLane;
  }
  return true;
}

function heldUp(
  level: Level,
  npc: Npc,
  road: Segment,
  place: OnSegment,
  cruise: number,
  others: Others,
  self: number,
): boolean {
  const wanted = Math.min(
    cruise,
    limitAt(road, place.pos),
    paceBefore(level, place, 0),
  );
  const slow = wanted - NPC_HELD_UNDER;
  if (npc.speed >= slow || npc.speed < NPC_LANE_MIN_SPEED) return false;
  const leader = leaderIn(level, place, others, self);
  if (leader === null || leader.speed >= slow) return false;
  return leader.gap <= stopDistance(wanted, level.grip);
}

function leftLaneTakes(
  level: Level,
  npc: Npc,
  road: Segment,
  place: OnSegment,
  cruise: number,
  exits: readonly number[],
): boolean {
  const to = place.lane - 1;
  if (to < 0 || place.lane >= road.lanes || road.ring) return false;
  if (cruise < NPC_LEFT_LANE_MIN_CRUISE) return false;
  const during = npc.speed * LANE_CHANGE_TICKS;
  const clear = Math.max(
    NPC_LANE_END_CLEAR,
    stopDistance(npc.speed, level.grip) + during,
  );
  return (
    road.length - place.pos > clear &&
    endOfLane(road, to, place.pos) === null &&
    !solidInChange(road, place.lane, place.pos, npc.speed) &&
    routeHolds(level, place.id, to, exits, npc.exitIndex)
  );
}

function overtaken(
  level: Level,
  npc: Npc,
  spot: OnSegment,
  bodies: readonly Body[],
): boolean {
  const road = segmentOf(level, spot.id);
  const slot = CAR_LENGTH + FOLLOW_GAP;
  const own = stopDistance(npc.speed, level.grip);
  return bodies.some((other) => {
    const { place } = other;
    if (place.kind !== "segment" || !inLane(other, -1)) return false;
    const theirs = stopDistance(other.speed, level.grip);
    if (place.id === spot.id)
      return Math.abs(place.pos - spot.pos) < Math.max(own, theirs) + slot;
    if (place.id !== road.oppositeId) return false;
    const gap = road.length - place.pos - spot.pos;
    return gap > -slot && gap < own + theirs + slot;
  });
}

function spotOpen(
  level: Level,
  npc: Npc,
  spot: OnSegment,
  others: Others,
  self: number,
): boolean {
  const bodies = others.filter(
    (other, n): other is Body => other !== undefined && n !== self,
  );
  if (spot.lane === 0 && overtaken(level, npc, spot, bodies)) return false;
  if (!spotFree(level, spot, npc.speed, bodies)) return false;
  const ahead = leaderIn(level, spot, others, self)?.gap ?? FAR;
  return ahead >= stopDistance(npc.speed, level.grip);
}

export function steerNpc(
  level: Level,
  npc: Npc,
  others: Others,
  self: number,
): Npc {
  const { place, laneChange, laneIntent } = npc;
  if (place.kind !== "segment") {
    if (laneChange === null && laneIntent === null) return npc;
    return { ...npc, laneChange: null, laneIntent: null };
  }
  if (laneChange !== null) {
    if (laneChange.ticksLeft > 1) {
      const ticksLeft = laneChange.ticksLeft - 1;
      return { ...npc, laneChange: { ...laneChange, ticksLeft } };
    }
    return {
      ...npc,
      place: { ...place, lane: laneChange.to },
      laneChange: null,
      laneIntent: null,
    };
  }
  if (npc.laneRest > 0) return { ...npc, laneRest: npc.laneRest - 1 };
  const spawn = level.traffic[npc.spawn];
  const road = segmentOf(level, place.id);
  const wants =
    spawn !== undefined &&
    leftLaneTakes(level, npc, road, place, spawn.mkmh, spawn.exits) &&
    heldUp(level, npc, road, place, spawn.mkmh, others, self);
  if (!wants) return laneIntent === null ? npc : { ...npc, laneIntent: null };
  if (laneIntent === null || laneIntent.ticksLeft > 0) {
    const ticksLeft = (laneIntent?.ticksLeft ?? NPC_LANE_SIGNAL_TICKS) - 1;
    return { ...npc, laneIntent: { side: "left", ticksLeft } };
  }
  const to = place.lane - 1;
  if (spotOpen(level, npc, { ...place, lane: to }, others, self))
    return {
      ...npc,
      laneChange: { to, ticksLeft: LANE_CHANGE_TICKS, solidCrossed: false },
    };
  if (laneIntent.ticksLeft <= -NPC_LANE_WAIT_TICKS)
    return { ...npc, laneIntent: null, laneRest: NPC_LANE_REST_TICKS };
  const ticksLeft = laneIntent.ticksLeft - 1;
  return { ...npc, laneIntent: { side: "left", ticksLeft } };
}
