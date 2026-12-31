import type { Level, Segment } from "@/game/sim/level";

function stranded({ lanes, laneEnds }: Segment, lane: number, at: number) {
  return ![lane - 1, lane + 1].some(
    (beside) =>
      beside >= 0 &&
      beside < lanes &&
      laneEnds.every((end) => end.lane !== beside || end.at > at),
  );
}

function segmentErrors(segment: Segment): string[] {
  const { laneEnds, length } = segment;
  const ending = laneEnds.map((end) => end.lane);
  const twice = ending.filter((lane, n) => ending.indexOf(lane) !== n);
  return [
    ...[...new Set(twice)].map((lane) => `lane ${lane} ends more than once`),
    ...laneEnds
      .filter((end) => end.at === 0)
      .map((end) => `lane ${end.lane} ends where it starts`),
    ...laneEnds
      .filter((end) => end.at === length)
      .map((end) => `lane ${end.lane} ends where the segment ends`),
    ...laneEnds
      .filter((end) => stranded(segment, end.lane, end.at))
      .map((end) => `lane ${end.lane} ends with no lane beside it to move to`),
  ];
}

export function laneErrors(level: Level): string[] {
  return level.segments.flatMap((segment, index) =>
    segmentErrors(segment).map((error) => `segment ${index}: ${error}`),
  );
}
