import { z } from "zod";

import type { Level } from "@/game/sim/level";
import { PENALTY_SECONDS } from "@/game/sim/tuning";
import { POS_PER_METRE, seconds } from "@/game/sim/units";

const MAX_SHAPE_DRIFT_M = 0.5;

const int = z.number().int();
const range = { from: int, to: int };
const shape = z.array(z.tuple([int, int]));
const turn = z.enum(["left", "straight", "right", "uturn"]);

const segmentSchema = z.strictObject({
  id: int,
  length: int,
  lanes: int,
  from: int,
  to: int,
  oppositeId: int.nullable(),
  median: z.boolean(),
  noEntry: z.boolean(),
  ring: z.boolean(),
  limits: z.array(z.strictObject({ from: int, mkmh: int })),
  solid: z.array(z.strictObject({ ...range, boundary: int })),
  laneEnds: z.array(z.strictObject({ lane: int, at: int })),
  curves: z.array(z.strictObject({ ...range, safeMkmh: int })),
  kerb: z.array(z.strictObject({ ...range, noStopping: z.boolean() })),
  shape,
});

const connectorSchema = z.strictObject({
  id: int,
  from: int,
  fromLane: int,
  to: int,
  toLane: int,
  length: int,
  turn,
  legal: z.boolean(),
  safeMkmh: int,
  yieldTo: z.array(int),
  conflicts: z.array(int),
  shape,
});

const lightsSchema = z.strictObject({
  offset: int,
  phases: z.array(
    z.strictObject({
      segmentId: int,
      offset: int,
      green: int,
      yellow: int,
      red: int,
    }),
  ),
});

export const levelSchema: z.ZodType<Level> = z.strictObject({
  id: z.string(),
  version: int,
  parTicks: int,
  grip: int,
  segments: z.array(segmentSchema),
  junctions: z.array(
    z.strictObject({
      id: int,
      roundabout: z.boolean(),
      connectors: z.array(connectorSchema),
      exits: z.array(
        z.strictObject({
          from: int,
          to: z.array(int),
          straight: int.nullable(),
        }),
      ),
      lights: lightsSchema.nullable(),
    }),
  ),
  crossings: z.array(
    z.strictObject({
      ...range,
      segmentId: int,
      period: int,
      offset: int,
      wait: int,
      cross: int,
    }),
  ),
  traffic: z.array(
    z.strictObject({
      tick: int,
      segmentId: int,
      lane: int,
      pos: int,
      mkmh: int,
      exits: z.array(int),
    }),
  ),
  start: z.strictObject({ segmentId: int, pos: int }),
  goal: z.strictObject({ ...range, segmentId: int }),
  guide: z.array(int),
});

function fractions(value: unknown, path: string): string[] {
  if (typeof value === "number")
    return Number.isInteger(value) ? [] : [`${path} is not an integer`];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    fractions(child, `${path}.${key}`),
  );
}

function driftM(length: number, points: readonly [number, number][]): number {
  let mm = 0;
  points.forEach(([x, y], index) => {
    const previous = points[index - 1];
    if (!previous) return;
    const [dx, dy] = [x - previous[0], y - previous[1]];
    mm += Math.sqrt(dx * dx + dy * dy);
  });
  return Math.abs(length / POS_PER_METRE - mm / 1000);
}

function shapeErrors(level: Level): string[] {
  const connectors = level.junctions.flatMap((junction) =>
    junction.connectors.map((connector) => ({
      name: `junction ${junction.id} connector ${connector.id}`,
      ...connector,
    })),
  );
  const segments = level.segments.map((segment) => ({
    name: `segment ${segment.id}`,
    ...segment,
  }));
  return [...segments, ...connectors]
    .filter((item) => driftM(item.length, item.shape) > MAX_SHAPE_DRIFT_M)
    .map((item) => `${item.name}: length is more than 0.5 m off its shape`);
}

function connectorErrors(level: Level): string[] {
  return level.junctions
    .filter((junction) => !junction.roundabout)
    .flatMap((junction) =>
      junction.exits.flatMap((exits) => {
        const lanes = level.segments[exits.from]?.lanes ?? 0;
        return exits.to.flatMap((to) =>
          Array.from({ length: lanes }, (_, lane) => lane)
            .filter(
              (lane) =>
                !junction.connectors.some(
                  (c) =>
                    c.from === exits.from && c.fromLane === lane && c.to === to,
                ),
            )
            .map(
              (lane) =>
                `junction ${junction.id}: no connector from segment ${exits.from} lane ${lane} to segment ${to}`,
            ),
        );
      }),
    );
}

function reachErrors(level: Level): string[] {
  const reached = new Set([level.goal.segmentId]);
  const connectors = level.junctions.flatMap((junction) => junction.connectors);
  let grew = true;
  while (grew) {
    grew = false;
    for (const connector of connectors) {
      if (!reached.has(connector.to) || reached.has(connector.from)) continue;
      reached.add(connector.from);
      grew = true;
    }
  }
  return level.segments
    .filter((segment) => !reached.has(segment.id))
    .map(
      (segment) => `segment ${segment.id}: the goal cannot be reached from it`,
    );
}

function lightErrors(level: Level): string[] {
  const longest = seconds(PENALTY_SECONDS.RED_LIGHT);
  return level.junctions.flatMap((junction) =>
    (junction.lights?.phases ?? [])
      .filter((phase) => phase.red > longest)
      .map(
        (phase) =>
          `junction ${junction.id}: red for segment ${phase.segmentId} lasts longer than ${PENALTY_SECONDS.RED_LIGHT} s`,
      ),
  );
}

export function validateLevel(level: Level): string[] {
  return [
    ...fractions(level, "level"),
    ...shapeErrors(level),
    ...connectorErrors(level),
    ...reachErrors(level),
    ...lightErrors(level),
  ];
}
