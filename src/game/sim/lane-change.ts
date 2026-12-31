import type { Command } from "./commands";
import { endOfLane, fitsLane } from "./lane-room";
import {
  fresh,
  laneBeside,
  solidInChange,
  waited,
  wishAfterRefusal,
} from "./lane-wish";
import { segmentOf, type Level, type Segment } from "./level";
import { onSolidLine, signalPenalty, type Side } from "./rules";
import type { Car, Place } from "./run-state";
import { LANE_CHANGE_TICKS, type PenaltyCode } from "./tuning";

type Outcome = { car: Car; codes: PenaltyCode[] };
type OnSegment = Extract<Place, { kind: "segment" }>;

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
): Outcome | null {
  const to = laneBeside(place.lane, side);
  const reach = place.pos + car.speed * LANE_CHANGE_TICKS;
  const stuck =
    car.speed === 0 && endOfLane(road, place.lane, place.pos) === null;
  if (stuck || reach > road.length || !fitsLane(road, to, place.pos, reach))
    return null;
  const signal = signalPenalty(car, side);
  const solidCrossed = onSolidLine(road, Math.max(place.lane, to), place.pos);
  return {
    car: {
      ...car,
      laneWish: null,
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
  if (laneChange === null) {
    const laneWish = wishAfterRefusal(road, car, place.lane, place.pos, side);
    return (
      started(car, place, road, side) ?? {
        car: { ...car, laneWish },
        codes: [],
      }
    );
  }
  const heading: Side = laneChange.to < place.lane ? "left" : "right";
  if (side === heading) {
    const oncoming = laneBeside(laneChange.to, side) === -1;
    const laneWish = oncoming ? null : fresh(car, side);
    return { car: { ...car, laneWish }, codes: [] };
  }
  return {
    car: {
      ...car,
      place: { ...place, lane: laneChange.to },
      laneWish: null,
      laneChange: {
        ...laneChange,
        to: place.lane,
        ticksLeft: LANE_CHANGE_TICKS - laneChange.ticksLeft,
      },
    },
    codes: [],
  };
}

function granted(level: Level, car: Car): Outcome | null {
  const { place, laneWish } = car;
  if (laneWish === null || place.kind !== "segment") return null;
  const road = segmentOf(level, place.id);
  const to = laneBeside(place.lane, laneWish.side);
  if (to === -1) return { car: { ...car, laneWish: null }, codes: [] };
  const outcome = started(car, place, road, laneWish.side);
  if (outcome === null) return null;
  if (solidInChange(road, Math.max(place.lane, to), place.pos, car.speed))
    return { car: { ...car, laneWish: null }, codes: [] };
  return outcome;
}

function remembered(level: Level, car: Car): Outcome {
  const { laneWish } = car;
  if (laneWish === null) return { car, codes: [] };
  if (car.place.kind !== "segment" || car.speed === 0)
    return { car: { ...car, laneWish: null }, codes: [] };
  if (car.laneChange !== null) return { car, codes: [] };
  return (
    granted(level, car) ?? {
      car: { ...car, laneWish: waited(laneWish) },
      codes: [],
    }
  );
}

function toggled(car: Car, side: Side): Car {
  return { ...car, signal: car.signal === side ? "off" : side, signalTicks: 0 };
}

function progressed(level: Level, car: Car): Outcome {
  const { place, laneChange } = car;
  const signalTicks = car.signal === "off" ? 0 : car.signalTicks + 1;
  if (laneChange === null || place.kind !== "segment")
    return { car: { ...car, signalTicks }, codes: [] };
  if (laneChange.ticksLeft > 1)
    return {
      car: {
        ...car,
        signalTicks,
        laneChange: { ...laneChange, ticksLeft: laneChange.ticksLeft - 1 },
      },
      codes: [],
    };
  const arrived: Car = {
    ...car,
    place: { ...place, lane: laneChange.to },
    laneChange: null,
  };
  const next = car.speed > 0 ? granted(level, arrived) : null;
  if (next && next.car.laneChange !== null)
    return { car: { ...next.car, signalTicks }, codes: next.codes };
  const done = settled(car, place, laneChange.to);
  return { car: { ...done, laneWish: null }, codes: [] };
}

export function steerLanes(
  level: Level,
  car: Car,
  presses: readonly Command[],
): Outcome {
  let next = car;
  let pressed = false;
  const codes: PenaltyCode[] = [];
  for (const command of presses) {
    if (command === "signalLeft") next = toggled(next, "left");
    else if (command === "signalRight") next = toggled(next, "right");
    else if (command === "laneLeft" || command === "laneRight") {
      const side = command === "laneLeft" ? "left" : "right";
      const outcome = steered(level, next, side);
      next = outcome.car;
      codes.push(...outcome.codes);
      pressed = true;
    }
  }
  if (!pressed) {
    const outcome = remembered(level, next);
    next = outcome.car;
    codes.push(...outcome.codes);
  }
  const moved = progressed(level, next);
  return { car: moved.car, codes: [...codes, ...moved.codes] };
}

export function settleAtEnd(car: Car): Car {
  const { place, laneChange } = car;
  if (place.kind !== "segment" || laneChange === null) return car;
  const nearer =
    laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS ? laneChange.to : place.lane;
  return settled(car, place, nearer);
}
