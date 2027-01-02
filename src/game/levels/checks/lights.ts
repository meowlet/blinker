import type { Junction, Level, LightPhase, Segment } from "@/game/sim/level";
import { lightAt } from "@/game/sim/lights";
import { limitAt } from "@/game/sim/rules";
import { stopDistance } from "@/game/sim/speed";
import {
  CRUISE_SNAP,
  PENALTY_SECONDS,
  SPEEDING_MARGIN,
  YELLOW_REACTION_TICKS,
} from "@/game/sim/tuning";
import { seconds } from "@/game/sim/units";

const COS_150 = -Math.sqrt(3) / 2;

function headingOf(segment: Segment | undefined): [number, number] | null {
  const [from, to] = segment?.shape.slice(-2) ?? [];
  if (!from || !to) return null;
  const [x, y] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.sqrt(x * x + y * y);
  return length > 0 ? [x / length, y / length] : null;
}

function opposite(level: Level, a: number, b: number): boolean {
  const first = headingOf(level.segments[a]);
  const second = headingOf(level.segments[b]);
  if (!first || !second) return false;
  return first[0] * second[0] + first[1] * second[1] < COS_150;
}

function cycleOf(phase: LightPhase): number {
  return phase.green + phase.yellow + phase.red;
}

function notRed(junction: Junction, phase: LightPhase, tick: number): boolean {
  return lightAt(junction, phase.segmentId, tick) !== "red";
}

function conflict(junction: Junction, a: number, b: number): boolean {
  return junction.connectors.some(
    (connector) =>
      connector.from === a &&
      connector.conflicts.some((id) => junction.connectors[id]?.from === b),
  );
}

function clashErrors(
  level: Level,
  junction: Junction,
  phases: LightPhase[],
): string[] {
  const cycle = phases[0] ? cycleOf(phases[0]) : 0;
  return phases.flatMap((a, index) =>
    phases.slice(index + 1).flatMap((b) => {
      if (opposite(level, a.segmentId, b.segmentId)) return [];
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

function yellowNeeded(level: Level, segment: Segment | undefined): number {
  if (!segment || segment.limits.every((limit) => limit.from > segment.length))
    return 0;
  const limit = limitAt(segment, segment.length);
  if (limit <= 0) return 0;
  const fastest = limit + SPEEDING_MARGIN;
  const tooClose =
    stopDistance(fastest, level.grip) + fastest * YELLOW_REACTION_TICKS - 1;
  return Math.floor(tooClose / Math.max(1, fastest - CRUISE_SNAP)) + 1;
}

export function lightErrors(level: Level): string[] {
  const fine = Math.min(
    PENALTY_SECONDS.RED_LIGHT,
    PENALTY_SECONDS.YELLOW_LIGHT,
  );
  const penalty = seconds(fine);
  return level.junctions.flatMap((junction) => {
    if (!junction.lights) return [];
    const { phases } = junction.lights;
    const lit = new Set(phases.map((phase) => phase.segmentId));
    const cycles = new Set(phases.map(cycleOf));
    const twice = [...lit].filter(
      (id) => phases.filter((phase) => phase.segmentId === id).length > 1,
    );
    const mistimed = phases.filter(
      (phase) => phase.green <= 0 || phase.yellow < 0 || phase.red < 0,
    );
    const sound =
      cycles.size === 1 &&
      !cycles.has(0) &&
      twice.length === 0 &&
      mistimed.length === 0;
    return [
      ...twice.map((id) => `segment ${id} has more than one light phase`),
      ...mistimed.map(
        (phase) =>
          `the light for segment ${phase.segmentId} needs a green longer than 0 and no negative time`,
      ),
      ...[...cycles]
        .filter((cycle) => cycles.size === 1 && cycle >= penalty)
        .map(
          (cycle) =>
            `its lights come round in ${cycle} ticks, running a red or a yellow (${fine} s) must cost more than waiting one round`,
        ),
      ...phases.flatMap((phase) => {
        const needed = yellowNeeded(level, level.segments[phase.segmentId]);
        return phase.yellow >= 0 && phase.yellow < needed
          ? [
              `yellow for segment ${phase.segmentId} lasts ${phase.yellow} ticks, a driver too close to stop needs ${needed} to cross`,
            ]
          : [];
      }),
      ...(cycles.size <= 1 && !cycles.has(0)
        ? []
        : ["its light cycles differ in length"]),
      ...level.segments
        .filter((segment) => segment.to === junction.id && !lit.has(segment.id))
        .map((segment) => `segment ${segment.id} has no light phase`),
      ...(sound ? clashErrors(level, junction, phases) : []),
    ].map((error) => `junction ${junction.id}: ${error}`);
  });
}
