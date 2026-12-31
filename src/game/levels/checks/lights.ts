import type { Junction, Level, LightPhase } from "@/game/sim/level";
import { PENALTY_SECONDS } from "@/game/sim/tuning";
import { seconds } from "@/game/sim/units";

function cycleOf(phase: LightPhase): number {
  return phase.green + phase.yellow + phase.red;
}

function notRed(junction: Junction, phase: LightPhase, tick: number): boolean {
  const cycle = cycleOf(phase);
  const shifted = tick - (junction.lights?.offset ?? 0) - phase.offset;
  return ((shifted % cycle) + cycle) % cycle < phase.green + phase.yellow;
}

function conflict(junction: Junction, a: number, b: number): boolean {
  return junction.connectors.some(
    (connector) =>
      connector.from === a &&
      connector.conflicts.some((id) => junction.connectors[id]?.from === b),
  );
}

function clashErrors(junction: Junction, phases: LightPhase[]): string[] {
  const cycle = phases[0] ? cycleOf(phases[0]) : 0;
  return phases.flatMap((a, index) =>
    phases.slice(index + 1).flatMap((b) => {
      if (a.offset === b.offset) return [];
      if (!conflict(junction, a.segmentId, b.segmentId)) return [];
      for (let tick = 0; tick < cycle; tick++)
        if (notRed(junction, a, tick) && notRed(junction, b, tick))
          return [
            `segments ${a.segmentId} and ${b.segmentId} conflict and are both not red at tick ${tick}`,
          ];
      return [];
    }),
  );
}

export function lightErrors(level: Level): string[] {
  const longest = seconds(PENALTY_SECONDS.RED_LIGHT);
  return level.junctions.flatMap((junction) => {
    if (!junction.lights) return [];
    const { phases } = junction.lights;
    const lit = new Set(phases.map((phase) => phase.segmentId));
    const cycles = new Set(phases.map(cycleOf));
    const sound = cycles.size === 1 && !cycles.has(0);
    return [
      ...phases
        .filter((phase) => phase.red > longest)
        .map(
          (phase) =>
            `red for segment ${phase.segmentId} lasts longer than ${PENALTY_SECONDS.RED_LIGHT} s`,
        ),
      ...(sound || phases.length === 0
        ? []
        : ["its light cycles differ in length"]),
      ...level.segments
        .filter((segment) => segment.to === junction.id && !lit.has(segment.id))
        .map((segment) => `segment ${segment.id} has no light phase`),
      ...(sound ? clashErrors(junction, phases) : []),
    ].map((error) => `junction ${junction.id}: ${error}`);
  });
}
