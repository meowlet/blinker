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
  const times: NonNullable<NodeSource["lightSeconds"]> =
    node.lightSeconds ?? LIGHT_SECONDS;
  const yellow = seconds(times.yellow);
  const longer = times.greenFor ?? {};
  const unknown = Object.keys(longer).find((id) =>
    branches.every((branch) => branch.roadId !== id || !branch.arrival),
  );
  if (unknown !== undefined)
    throw new Error(
      `node ${node.id}: road ${unknown} has no light here to give a green of its own`,
    );
  const greenOf = (group: Branch[]): number =>
    seconds(
      Math.max(...group.map((branch) => longer[branch.roadId] ?? times.green)),
    );
  if (
    seconds(times.green) <= 0 ||
    yellow < 0 ||
    Object.values(longer).some((green) => seconds(green) <= 0)
  )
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
  const greens = groups.map(greenOf);
  const cycle = greens.reduce((sum, green) => sum + green + yellow, 0);
  const starts = greens.map((_, index) =>
    greens.slice(0, index).reduce((sum, green) => sum + green + yellow, 0),
  );
  const phases = groups.flatMap((group, index) =>
    group.flatMap((branch) => {
      const green = greens[index] ?? 0;
      return branch.arrival
        ? [
            {
              segmentId: branch.arrival.segment.id,
              offset: starts[index] ?? 0,
              green,
              yellow,
              red: cycle - green - yellow,
            },
          ]
        : [];
    }),
  );
  return {
    offset: seconds(times.startS ?? 0),
    phases: phases.sort((a, b) => a.segmentId - b.segmentId),
  };
}
