import type { Level, Segment } from "@/game/sim/level";

function segmentErrors({ curves }: Segment): string[] {
  return [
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
