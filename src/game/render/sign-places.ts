import type { Level, Segment } from "@/game/sim/level";

export function givesWay(level: Level, segment: Segment): boolean {
  const junction = level.junctions[segment.to];
  if (!junction || junction.lights !== null || segment.ring) return false;
  return junction.connectors.some(
    (connector) =>
      connector.from === segment.id &&
      (connector.turn === "straight" || connector.turn === "right") &&
      connector.yieldTo.length > 0,
  );
}
