import type { Level, Segment } from "@/game/sim/level";

function segmentErrors({ lanes, laneEnds }: Segment): string[] {
  const ending = laneEnds.map((end) => end.lane);
  const twice = ending.filter((lane, n) => ending.indexOf(lane) !== n);
  const open = Array.from({ length: lanes }, (_, lane) => lane).filter(
    (lane) => !ending.includes(lane),
  );
  return [
    ...[...new Set(twice)].map((lane) => `lane ${lane} ends more than once`),
    ...(open.length === 0 ? ["every lane ends"] : []),
    ...laneEnds
      .filter((end) => end.at === 0)
      .map((end) => `lane ${end.lane} ends where it starts`),
  ];
}

export function laneErrors(level: Level): string[] {
  return level.segments.flatMap((segment, index) =>
    segmentErrors(segment).map((error) => `segment ${index}: ${error}`),
  );
}
