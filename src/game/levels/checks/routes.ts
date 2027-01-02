import type { Connector, Level, Range } from "@/game/sim/level";

function connectorsOf(level: Level): Connector[] {
  return level.junctions.flatMap((junction) => junction.connectors);
}

export function missingConnectorErrors(level: Level): string[] {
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

export function reachErrors(level: Level): string[] {
  const reached = new Set([level.goal.segmentId]);
  const connectors = connectorsOf(level);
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

export function legalRouteErrors(level: Level): string[] {
  const reached = new Set([level.start.segmentId]);
  const connectors = connectorsOf(level).filter(
    (connector) => connector.legal && !level.segments[connector.to]?.noEntry,
  );
  let grew = true;
  while (grew) {
    grew = false;
    for (const connector of connectors) {
      if (!reached.has(connector.from) || reached.has(connector.to)) continue;
      reached.add(connector.to);
      grew = true;
    }
  }
  return reached.has(level.goal.segmentId)
    ? []
    : ["the goal cannot be reached legally from the start"];
}

export function guideErrors(level: Level): string[] {
  const connectors = connectorsOf(level);
  return level.guide.slice(1).flatMap((to, index) => {
    const from = level.guide[index];
    return connectors.some((c) => c.from === from && c.to === to)
      ? []
      : [`guide: no connector from segment ${from} to segment ${to}`];
  });
}

export function kerbErrors(level: Level): string[] {
  const { start, goal } = level;
  const places: [string, number, Range][] = [
    ["start", start.segmentId, { from: start.pos, to: start.pos }],
    ["goal", goal.segmentId, goal],
  ];
  return places.flatMap(([name, segmentId, place]) =>
    level.segments[segmentId]?.kerb.some(
      (kerb) => kerb.from <= place.from && place.to <= kerb.to,
    )
      ? []
      : [`${name}: it is not beside a kerb`],
  );
}

export function trafficErrors(level: Level): string[] {
  return level.traffic.flatMap((spawn, index) => {
    let segmentId = spawn.segmentId;
    for (const exit of spawn.exits) {
      const junction = level.junctions[level.segments[segmentId]?.to ?? -1];
      const next = junction?.exits.find((exits) => exits.from === segmentId)
        ?.to[exit];
      if (next === undefined)
        return [
          `traffic ${index}: exit ${exit} does not exist where segment ${segmentId} ends`,
        ];
      segmentId = next;
    }
    return [];
  });
}
