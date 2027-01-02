import type { Level, TrafficSpawn } from "@/game/sim/level";
import { CAR_LENGTH } from "@/game/sim/tuning";

function routeErrors(level: Level, spawn: TrafficSpawn): string[] {
  let { segmentId, lane, pos } = spawn;
  for (const exit of [...spawn.exits, null]) {
    const road = level.segments[segmentId];
    if (!road) return [];
    if (road.laneEnds.some((end) => end.lane === lane && end.at >= pos))
      return [`lane ${lane} of segment ${segmentId} ends on its way`];
    if (exit === null) return [];
    const junction = level.junctions[road.to];
    const to = junction?.exits.find((exits) => exits.from === segmentId)?.to[
      exit
    ];
    if (!junction || to === undefined) return [];
    const from = segmentId;
    const connector = junction.connectors.find(
      (c) => c.from === from && c.fromLane === lane && c.to === to,
    );
    if (!connector)
      return [
        `lane ${lane} of segment ${segmentId} has no connector for exit ${exit}`,
      ];
    segmentId = connector.to;
    lane = connector.toLane;
    pos = 0;
  }
  return [];
}

export function spawnErrors(level: Level): string[] {
  return level.traffic.flatMap((spawn, index) => {
    const under = level.traffic.findIndex(
      (other, n) =>
        n < index &&
        other.tick === spawn.tick &&
        other.segmentId === spawn.segmentId &&
        other.lane === spawn.lane &&
        Math.abs(other.pos - spawn.pos) < CAR_LENGTH,
    );
    return [
      ...(spawn.mkmh > 0 ? [] : ["its speed is not above 0"]),
      ...(under === -1 ? [] : [`it appears on top of traffic ${under}`]),
      ...routeErrors(level, spawn),
    ].map((error) => `traffic ${index}: ${error}`);
  });
}
