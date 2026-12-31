import type { Junction } from "@/game/sim/level";
import { seconds } from "@/game/sim/units";

import { dot } from "./geometry";
import type { Branch } from "./junctions";
import { LIGHT_SECONDS, type NodeSource } from "./source";

const COS_150 = -Math.sqrt(3) / 2;

export function lightsFor(
  node: NodeSource,
  branches: Branch[],
): Junction["lights"] {
  const times = node.lightSeconds ?? LIGHT_SECONDS;
  const [green, yellow] = [seconds(times.green), seconds(times.yellow)];
  if (green <= 0 || yellow < 0)
    throw new Error(`node ${node.id}: its light times must be positive`);
  const groups: Branch[][] = [];
  for (const branch of branches) {
    if (!branch.arrival) continue;
    const opposite = groups.find((group) =>
      group.every((member) => dot(member.outward, branch.outward) < COS_150),
    );
    if (opposite) opposite.push(branch);
    else groups.push([branch]);
  }
  const turn = green + yellow;
  const phases = groups.flatMap((group, index) =>
    group.flatMap((branch) =>
      branch.arrival
        ? [
            {
              segmentId: branch.arrival.segment.id,
              offset: index * turn,
              green,
              yellow,
              red: (groups.length - 1) * turn,
            },
          ]
        : [],
    ),
  );
  return {
    offset: 0,
    phases: phases.sort((a, b) => a.segmentId - b.segmentId),
  };
}
