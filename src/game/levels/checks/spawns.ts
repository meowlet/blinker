import type { Level } from "@/game/sim/level";
import { CAR_LENGTH } from "@/game/sim/tuning";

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
      ...(spawn.mkmh > 0 ? [] : [`traffic ${index}: its speed is not above 0`]),
      ...(under === -1
        ? []
        : [`traffic ${index}: it appears on top of traffic ${under}`]),
    ];
  });
}
