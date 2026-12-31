import type { Command } from "./commands";
import { segmentOf, type Level, type Segment } from "./level";
import { onSolidLine, signalPenalty, type Side } from "./rules";
import type { Car, Place } from "./run-state";
import { LANE_CHANGE_TICKS, type PenaltyCode } from "./tuning";

type Outcome = { car: Car; codes: PenaltyCode[] };
type OnSegment = Extract<Place, { kind: "segment" }>;

function kerbEnd(road: Segment, pos: number): number | null {
  let end: number | null = null;
  let reached = pos;
  let grew = true;
  while (grew) {
    grew = false;
    for (const kerb of road.kerb) {
      if (kerb.from > reached || kerb.to < reached) continue;
      if (end !== null && kerb.to <= end) continue;
      end = kerb.to;
      reached = kerb.to;
      grew = true;
    }
  }
  return end;
}

function endOfLane(road: Segment, lane: number, pos: number): number | null {
  if (lane === road.lanes) return kerbEnd(road, pos);
  let nearest: number | null = null;
  for (const end of road.laneEnds) {
    if (end.lane !== lane || end.at < pos) continue;
    if (nearest === null || end.at < nearest) nearest = end.at;
  }
  return nearest;
}

export function laneExists(road: Segment, lane: number, pos: number): boolean {
  if (lane === -1) return !road.median && road.oppositeId !== null;
  if (lane === road.lanes) return kerbEnd(road, pos) !== null;
  return lane >= 0 && lane < road.lanes;
}

function fitsLane(road: Segment, lane: number, pos: number, reach: number) {
  if (!laneExists(road, lane, pos)) return false;
  if (lane === road.lanes) return (kerbEnd(road, pos) ?? pos) >= reach;
  return !road.laneEnds.some((end) => end.lane === lane && end.at < reach);
}

function settled(car: Car, place: OnSegment, lane: number): Car {
  return {
    ...car,
    place: { ...place, lane },
    laneChange: null,
    signal: "off",
    signalTicks: 0,
  };
}

function started(
  car: Car,
  place: OnSegment,
  road: Segment,
  side: Side,
): Outcome {
  const to = place.lane + (side === "left" ? -1 : 1);
  const reach = place.pos + car.speed * LANE_CHANGE_TICKS;
  const stuck =
    car.speed === 0 && endOfLane(road, place.lane, place.pos) === null;
  if (stuck || reach > road.length || !fitsLane(road, to, place.pos, reach))
    return { car, codes: [] };
  const signal = signalPenalty(car, side);
  const solidCrossed = onSolidLine(road, Math.max(place.lane, to), place.pos);
  return {
    car: {
      ...car,
      laneChange: { to, ticksLeft: LANE_CHANGE_TICKS, solidCrossed },
    },
    codes: [
      ...(signal === null ? [] : [signal]),
      ...(solidCrossed ? (["SOLID_LINE"] as const) : []),
    ],
  };
}

function steered(level: Level, car: Car, side: Side): Outcome {
  const { place, laneChange } = car;
  if (place.kind !== "segment") return { car, codes: [] };
  const road = segmentOf(level, place.id);
  if (laneChange === null) return started(car, place, road, side);
  const heading: Side = laneChange.to < place.lane ? "left" : "right";
  if (side === heading) return { car, codes: [] };
  return {
    car: {
      ...car,
      place: { ...place, lane: laneChange.to },
      laneChange: {
        ...laneChange,
        to: place.lane,
        ticksLeft: LANE_CHANGE_TICKS - laneChange.ticksLeft,
      },
    },
    codes: [],
  };
}

function toggled(car: Car, side: Side): Car {
  return { ...car, signal: car.signal === side ? "off" : side, signalTicks: 0 };
}

function progressed(car: Car): Car {
  const { place, laneChange } = car;
  const signalTicks = car.signal === "off" ? 0 : car.signalTicks + 1;
  if (laneChange === null || place.kind !== "segment")
    return { ...car, signalTicks };
  if (laneChange.ticksLeft <= 1) return settled(car, place, laneChange.to);
  return {
    ...car,
    signalTicks,
    laneChange: { ...laneChange, ticksLeft: laneChange.ticksLeft - 1 },
  };
}

export function steerLanes(
  level: Level,
  car: Car,
  presses: readonly Command[],
): Outcome {
  let next = car;
  const codes: PenaltyCode[] = [];
  for (const command of presses) {
    if (command === "signalLeft") next = toggled(next, "left");
    else if (command === "signalRight") next = toggled(next, "right");
    else if (command === "laneLeft" || command === "laneRight") {
      const side = command === "laneLeft" ? "left" : "right";
      const outcome = steered(level, next, side);
      next = outcome.car;
      codes.push(...outcome.codes);
    }
  }
  return { car: progressed(next), codes };
}

export function roomBeforeLaneEnd(
  level: Level,
  car: Pick<Car, "place" | "laneChange">,
  room: number,
): number {
  const { place, laneChange } = car;
  if (place.kind !== "segment") return room;
  const road = segmentOf(level, place.id);
  let nearest = room;
  for (const lane of [place.lane, laneChange?.to]) {
    if (lane === undefined) continue;
    const end = endOfLane(road, lane, place.pos);
    if (end !== null) nearest = Math.min(nearest, end - place.pos);
  }
  return nearest;
}

export function settleAtEnd(level: Level, car: Car): Car {
  const { place, laneChange } = car;
  if (place.kind !== "segment" || laneChange === null) return car;
  if (place.pos < segmentOf(level, place.id).length) return car;
  const nearer =
    laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS ? laneChange.to : place.lane;
  return settled(car, place, nearer);
}
