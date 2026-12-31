import type { Level, Segment } from "@/game/sim/level";

function segmentErrors({ limits }: Segment): string[] {
  const [first] = limits;
  if (!first) return ["it has no speed limit"];
  return [
    ...(first.from === 0 ? [] : ["its first limit does not start at 0"]),
    ...(limits.some((limit, n) => {
      const before = limits[n - 1];
      return before !== undefined && limit.from <= before.from;
    })
      ? ["its limits are not in ascending order"]
      : []),
    ...(limits.some((limit) => limit.mkmh <= 0)
      ? ["a limit is not above 0"]
      : []),
  ];
}

export function limitErrors(level: Level): string[] {
  return level.segments.flatMap((segment, index) =>
    segmentErrors(segment).map((error) => `segment ${index}: ${error}`),
  );
}
