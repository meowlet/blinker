import { mustYield, signalsAway, type Others } from "./gates";
import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Connector,
  type Junction,
  type Level,
  type Segment,
} from "./level";
import { lightAt } from "./lights";
import type { JunctionEvent } from "./path";
import type { Car, Place } from "./run-state";
import {
  CARGO_CURVE_GRACE_TICKS,
  CARGO_CURVE_REPEAT_TICKS,
  LANE_CHANGE_TICKS,
  SIGNAL_MIN_TICKS,
  SPEEDING_MARGIN,
  SPEEDING_REPEAT_TICKS,
  SPEEDING_TICKS,
  type BonusCode,
  type PenaltyCode,
} from "./tuning";

export function limitAt(segment: Segment, pos: number): number {
  let mkmh: number | null = null;
  for (const limit of segment.limits) {
    if (limit.from <= pos) mkmh = limit.mkmh;
  }
  if (mkmh === null)
    throw new Error(`segment ${segment.id} has no limit at ${pos}`);
  return mkmh;
}

function laneOf({ place, laneChange }: Car): number | null {
  if (place.kind !== "segment") return null;
  const across =
    laneChange !== null && laneChange.ticksLeft * 2 <= LANE_CHANGE_TICKS;
  return across ? laneChange.to : place.lane;
}

function speedingTicks(level: Level, car: Car): number {
  const { place } = car;
  if (place.kind !== "segment") return car.speedingTicks;
  const road = segmentOf(level, place.id);
  const oncoming =
    laneOf(car) === -1 ? level.segments[road.oppositeId ?? -1] : undefined;
  const limit = oncoming
    ? limitAt(oncoming, Math.max(0, road.length - place.pos))
    : limitAt(road, place.pos);
  return car.speed > limit + SPEEDING_MARGIN ? car.speedingTicks + 1 : 0;
}

export type Side = "left" | "right";

export function signalPenalty(
  car: Pick<Car, "signal" | "signalTicks">,
  side: Side,
): PenaltyCode | null {
  if (car.signal === "off") return "NO_SIGNAL";
  if (car.signal !== side) return "WRONG_SIGNAL";
  return car.signalTicks < SIGNAL_MIN_TICKS ? "LATE_SIGNAL" : null;
}

export function onSolidLine(
  road: Segment,
  boundary: number,
  pos: number,
): boolean {
  return road.solid.some(
    (line) => line.boundary === boundary && line.from <= pos && pos <= line.to,
  );
}

function crossesSolid(level: Level, car: Car): boolean {
  const { place, laneChange } = car;
  if (place.kind !== "segment" || laneChange === null) return false;
  const boundary = Math.max(place.lane, laneChange.to);
  return onSolidLine(segmentOf(level, place.id), boundary, place.pos);
}

const FULL_GRIP = 1000;

function safeSpeedAt(level: Level, place: Place): number | null {
  if (place.kind === "connector") {
    const junction = junctionOf(level, place.junctionId);
    return connectorOf(junction, place.id).safeMkmh;
  }
  const curve = segmentOf(level, place.id).curves.find(
    (range) => range.from <= place.pos && place.pos <= range.to,
  );
  return curve?.safeMkmh ?? null;
}

export function allowedSpeed(level: Level, place: Place): number {
  const safe = safeSpeedAt(level, place);
  const curve =
    safe === null ? null : Math.floor((safe * level.grip) / FULL_GRIP);
  if (place.kind === "connector") return curve ?? 0;
  const limit = limitAt(segmentOf(level, place.id), place.pos);
  return curve === null ? limit : Math.min(limit, curve);
}

function tooFastForCurve(level: Level, car: Car): boolean {
  const safe = safeSpeedAt(level, car.place);
  if (safe === null) return false;
  const limit = Math.floor((safe * level.grip) / FULL_GRIP) + SPEEDING_MARGIN;
  return car.speed > limit;
}

function cutsIn(
  level: Level,
  junction: Junction,
  connector: Connector,
  others: Others,
  tick: number,
): boolean {
  const { yieldTo } = connector;
  if (yieldTo.length === 0 || others.length === 0) return false;
  const inside = others.some((other) => {
    const place = other?.place;
    return (
      place?.kind === "connector" &&
      place.junctionId === junction.id &&
      yieldTo.includes(place.id)
    );
  });
  if (inside) return true;
  const open = yieldTo.filter((id) => {
    const from = junction.connectors[id]?.from;
    return from !== undefined && lightAt(junction, from, tick) !== "red";
  });
  const watched = others.map((other) =>
    other && signalsAway(level, junction, yieldTo, other) ? undefined : other,
  );
  return mustYield(level, junction, { ...connector, yieldTo: open }, watched);
}

export function judgeCrossing(
  level: Level,
  crossing: JunctionEvent,
  tick: number,
  others: Others = [],
): { codes: PenaltyCode[]; bonuses: BonusCode[] } {
  const { junction, connector } = crossing;
  if (crossing.kind === "leave") {
    const barred = segmentOf(level, connector.to).noEntry;
    return { codes: barred ? ["NO_ENTRY"] : [], bonuses: [] };
  }
  const codes: PenaltyCode[] = connector.legal ? [] : ["WRONG_LANE"];
  const light = lightAt(junction, connector.from, tick);
  if (light === "red") codes.push("RED_LIGHT");
  else if (light === "yellow" && crossing.couldStopOnYellow === true)
    codes.push("YELLOW_LIGHT");
  if (cutsIn(level, junction, connector, others, tick)) codes.push("NO_YIELD");
  const { turn } = connector;
  if (junction.roundabout) {
    const onRing = segmentOf(level, connector.from).ring;
    const side: Side | null = !onRing
      ? "left"
      : turn === "right"
        ? "right"
        : null;
    const shown = side !== null && signalPenalty(crossing, side) === null;
    return { codes, bonuses: shown ? ["ROUNDABOUT_SIGNAL"] : [] };
  }
  if (turn === "straight") {
    if (crossing.signal !== "off" && !crossing.changingLane)
      codes.push("SIGNAL_NO_TURN");
  } else {
    const fault = signalPenalty(crossing, turn === "right" ? "right" : "left");
    if (fault !== null) codes.push(fault);
  }
  return { codes, bonuses: [] };
}

export function checkRules(
  level: Level,
  car: Car,
): { car: Car; codes: PenaltyCode[] } {
  const codes: PenaltyCode[] = [];
  let next = car;
  const ticks = speedingTicks(level, car);
  if (ticks !== car.speedingTicks) {
    next = { ...next, speedingTicks: ticks };
    const beyond = ticks - SPEEDING_TICKS - 1;
    if (beyond >= 0 && beyond % SPEEDING_REPEAT_TICKS === 0)
      codes.push("SPEEDING");
  }
  const curveTicks = tooFastForCurve(level, next) ? next.curveTicks + 1 : 0;
  if (curveTicks !== next.curveTicks) {
    next = { ...next, curveTicks };
    const beyond = curveTicks - CARGO_CURVE_GRACE_TICKS;
    if (beyond >= 0 && beyond % CARGO_CURVE_REPEAT_TICKS === 0)
      codes.push("CARGO_CURVE");
  }
  const { laneChange } = next;
  if (laneChange && !laneChange.solidCrossed && crossesSolid(level, next)) {
    next = { ...next, laneChange: { ...laneChange, solidCrossed: true } };
    codes.push("SOLID_LINE");
  }
  return { car: next, codes };
}
