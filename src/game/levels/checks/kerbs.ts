import type { Level, Range, Segment } from "@/game/sim/level";
import { CAR_LENGTH } from "@/game/sim/tuning";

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
    if (kerb.noStopping) return;
    level.crossings.forEach((crossing, n) => {
      if (crossing.segmentId === segment.id && bodyOn(kerb, crossing))
        errors.push(`kerb range ${index} allows stopping on crossing ${n}`);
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
    ...level.crossings.flatMap((crossing, n) =>
      crossing.segmentId === start.segmentId && bodyOn(at, crossing)
        ? [`start: it is on crossing ${n}`]
        : [],
    ),
    ...(inGoal ? ["start: it is inside the goal"] : []),
  ];
}
