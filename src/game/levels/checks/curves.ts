import type { Level, Segment } from "@/game/sim/level";

function signedAbove(segment: Segment, curve: Segment["curves"][number]) {
  return segment.limits.some((limit, n) => {
    const until = segment.limits[n + 1]?.from ?? segment.length + 1;
    return (
      limit.mkmh > curve.safeMkmh &&
      limit.from <= curve.to &&
      curve.from < until
    );
  });
}

function segmentErrors(segment: Segment): string[] {
  const { curves } = segment;
  return [
    ...(curves.some((curve) => signedAbove(segment, curve))
      ? ["a curve has a safe speed below the speed limit shown there"]
      : []),
    ...(curves.some((curve, n) => {
      const before = curves[n - 1];
      return before !== undefined && curve.from < before.to;
    })
      ? ["its curves overlap or are not in ascending order"]
      : []),
    ...(curves.some((curve) => curve.safeMkmh <= 0)
      ? ["a curve has a safe speed that is not above 0"]
      : []),
  ];
}

export function curveErrors(level: Level): string[] {
  return [
    ...level.segments.flatMap((segment, index) =>
      segmentErrors(segment).map((error) => `segment ${index}: ${error}`),
    ),
    ...level.junctions.flatMap((junction) =>
      junction.connectors
        .filter((connector) => connector.safeMkmh <= 0)
        .map(
          (connector) =>
            `junction ${junction.id} connector ${connector.id}: its safe speed is not above 0`,
        ),
    ),
  ];
}
