import type { Level, Range, Segment } from "@/game/sim/level";
import { stopDistance } from "@/game/sim/speed";
import { ACCEL, CAR_LENGTH, KERB_MAX_SPEED } from "@/game/sim/tuning";
import { brakeDistance } from "@/game/sim/units";

import { stopReach } from "./crossings";

function bodyOn(front: Range, area: Range): boolean {
  return front.to > area.from && front.from - CAR_LENGTH < area.to;
}

function segmentErrors(level: Level, segment: Segment): string[] {
  const errors: string[] = [];
  segment.kerb.forEach((kerb, index) => {
    segment.kerb.forEach((other, n) => {
      if (n <= index || kerb.noStopping === other.noStopping) return;
      if (kerb.from < other.to && other.from < kerb.to)
        errors.push(
          `kerb ranges ${index} and ${n} overlap with different stopping rules`,
        );
    });
    level.crossings.forEach((crossing, n) => {
      if (crossing.segmentId !== segment.id) return;
      const area = {
        ...crossing,
        from: crossing.from - stopReach(level, crossing),
      };
      if (bodyOn(kerb, area))
        errors.push(
          `kerb range ${index} is within stopping distance of crossing ${n}`,
        );
    });
  });
  return errors;
}

export function kerbRuleErrors(level: Level): string[] {
  const { start, goal } = level;
  const at = { from: start.pos, to: start.pos };
  const barred = level.segments[goal.segmentId]?.kerb.some(
    (kerb) => kerb.noStopping && bodyOn(goal, kerb),
  );
  const barredStart = level.segments[start.segmentId]?.kerb.some(
    (kerb) => kerb.noStopping && bodyOn(at, kerb),
  );
  const runUp =
    brakeDistance(KERB_MAX_SPEED, ACCEL) +
    stopDistance(KERB_MAX_SPEED, level.grip);
  const near =
    start.segmentId === goal.segmentId &&
    start.pos < goal.from &&
    goal.from - start.pos < runUp;
  const inGoal =
    start.segmentId === goal.segmentId &&
    goal.from <= start.pos &&
    start.pos <= goal.to;
  return [
    ...level.segments.flatMap((segment, index) =>
      segmentErrors(level, segment).map(
        (error) => `segment ${index}: ${error}`,
      ),
    ),
    ...(barred ? ["goal: stopping is barred beside it"] : []),
    ...(goal.to - goal.from < CAR_LENGTH
      ? ["goal: it is shorter than a car"]
      : []),
    ...(barredStart ? ["start: stopping is barred beside it"] : []),
    ...level.crossings.flatMap((crossing, n) =>
      crossing.segmentId === start.segmentId && bodyOn(at, crossing)
        ? [`start: it is on crossing ${n}`]
        : [],
    ),
    ...(inGoal ? ["start: it is inside the goal"] : []),
    ...(near
      ? [
          "start: it is nearer the goal than a car needs to reach kerb speed and stop",
        ]
      : []),
  ];
}
