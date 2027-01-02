import { z } from "zod";

import type { Level } from "@/game/sim/level";

import { approachErrors } from "./checks/approach";
import { crossingErrors } from "./checks/crossings";
import { curveErrors } from "./checks/curves";
import { kerbRuleErrors } from "./checks/kerbs";
import { laneErrors } from "./checks/lanes";
import { lightErrors } from "./checks/lights";
import { limitErrors } from "./checks/limits";
import { referenceErrors } from "./checks/references";
import {
  guideErrors,
  kerbErrors,
  legalRouteErrors,
  missingConnectorErrors,
  reachErrors,
  trafficErrors,
} from "./checks/routes";
import { fractions, shapeErrors } from "./checks/shapes";
import { spawnErrors } from "./checks/spawns";
import { ringExitErrors, turnErrors } from "./checks/turns";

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
  parTicks: int.positive(),
  grip: int.min(100).max(1000),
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
      kind: z.enum(["car", "lorry", "bus"]),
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

export function validateLevel(level: Level): string[] {
  const broken = [...fractions(level, "level"), ...referenceErrors(level)];
  if (broken.length > 0) return broken;
  return [
    ...shapeErrors(level),
    ...limitErrors(level),
    ...laneErrors(level),
    ...curveErrors(level),
    ...approachErrors(level),
    ...missingConnectorErrors(level),
    ...reachErrors(level),
    ...legalRouteErrors(level),
    ...guideErrors(level),
    ...kerbErrors(level),
    ...kerbRuleErrors(level),
    ...trafficErrors(level),
    ...spawnErrors(level),
    ...lightErrors(level),
    ...crossingErrors(level),
    ...turnErrors(level),
    ...ringExitErrors(level),
  ];
}
