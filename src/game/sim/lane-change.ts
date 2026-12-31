import type { Command } from "./commands";
import { segmentOf, type Level, type Segment } from "./level";
import { signalPenalty, type Side } from "./rules";
import type { Car, Place } from "./run-state";
import { LANE_CHANGE_TICKS, type PenaltyCode } from "./tuning";

type Outcome = { car: Car; codes: PenaltyCode[] };
type OnSegment = Extract<Place, { kind: "segment" }>;

export function laneExists(
  segment: Segment,
  lane: number,
  pos: number,
): boolean {
  if (lane === -1) return !segment.median && segment.oppositeId !== null;
  if (lane === segment.lanes)
    return segment.kerb.some((kerb) => kerb.from <= pos && pos <= kerb.to);
  return lane >= 0 && lane < segment.lanes;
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
  if (
    car.speed === 0 ||
    reach > road.length ||
    !laneExists(road, to, place.pos) ||
    road.laneEnds.some((end) => end.lane === to && end.at < reach)
  )
    return { car, codes: [] };
  const code = signalPenalty(car, side);
  return {
    car: {
      ...car,
      laneChange: { to, ticksLeft: LANE_CHANGE_TICKS, solidCrossed: false },
    },
    codes: code === null ? [] : [code],
  };
}

function steered(level: Level, car: Car, side: Side): Outcome {
  const { place, laneChange } = car;
  if (place.kind !== "segment") return { car, codes: [] };
  const road = segmentOf(level, place.id);
  if (laneChange === null) return started(car, place, road, side);
  const heading: Side = laneChange.to < place.lane ? "left" : "right";
  if (side === heading || !laneExists(road, place.lane, place.pos))
    return { car, codes: [] };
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
  let nearest = room;
  for (const end of segmentOf(level, place.id).laneEnds) {
    if (end.lane !== place.lane && end.lane !== laneChange?.to) continue;
    if (end.at >= place.pos) nearest = Math.min(nearest, end.at - place.pos);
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
