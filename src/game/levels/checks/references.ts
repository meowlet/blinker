import type { Junction, Level, Range, Segment } from "@/game/sim/level";

function outside(segment: Segment, { from, to }: Range): boolean {
  return from < 0 || from > to || to > segment.length;
}

function noLane(segment: Segment, lane: number): boolean {
  return lane < 0 || lane >= segment.lanes;
}

function oppositeErrors(
  level: Level,
  segment: Segment,
  index: number,
): string[] {
  if (segment.oppositeId === null) return [];
  const opposite = level.segments[segment.oppositeId];
  const pair = `its opposite segment ${segment.oppositeId}`;
  if (!opposite) return [`${pair} does not exist`];
  if (opposite.oppositeId !== index) return [`${pair} does not point back`];
  if (opposite.length !== segment.length)
    return [`its length differs from ${pair}`];
  return [];
}

function segmentErrors(
  level: Level,
  segment: Segment,
  index: number,
): string[] {
  const point = (at: number): Range => ({ from: at, to: at });
  const parts: [string, Range[]][] = [
    ["limit", segment.limits.map((limit) => point(limit.from))],
    ["solid line", segment.solid],
    ["lane end", segment.laneEnds.map((end) => point(end.at))],
    ["curve", segment.curves],
    ["kerb", segment.kerb],
  ];
  return [
    ...(segment.id === index ? [] : [`its id is ${segment.id}`]),
    ...(segment.lanes >= 1 ? [] : ["it has no lanes"]),
    ...(segment.length > 0 ? [] : ["it has no length"]),
    ...[segment.from, segment.to]
      .filter((id) => !level.junctions[id])
      .map((id) => `junction ${id} does not exist`),
    ...oppositeErrors(level, segment, index),
    ...parts.flatMap(([name, ranges]) =>
      ranges.some((range) => outside(segment, range))
        ? [`a ${name} lies outside it`]
        : [],
    ),
    ...segment.solid
      .filter((line) => noLane(segment, line.boundary))
      .map((line) => `a solid line is on boundary ${line.boundary}`),
    ...segment.laneEnds
      .filter((end) => noLane(segment, end.lane))
      .map((end) => `a lane end is on lane ${end.lane}`),
  ].map((error) => `segment ${index}: ${error}`);
}

function connectorErrors(
  level: Level,
  junction: Junction,
  junctionId: number,
): string[] {
  return junction.connectors.flatMap((connector, index) => {
    const ends: [number, number, "to" | "from", string][] = [
      [connector.from, connector.fromLane, "to", "end"],
      [connector.to, connector.toLane, "from", "start"],
    ];
    return [
      ...(connector.id === index ? [] : [`its id is ${connector.id}`]),
      ...ends.flatMap(([id, lane, side, verb]) => {
        const segment = level.segments[id];
        if (!segment) return [`segment ${id} does not exist`];
        return [
          ...(segment[side] === junctionId
            ? []
            : [`segment ${id} does not ${verb} at this junction`]),
          ...(noLane(segment, lane)
            ? [`segment ${id} has no lane ${lane}`]
            : []),
        ];
      }),
      ...[...connector.yieldTo, ...connector.conflicts]
        .filter((id) => !junction.connectors[id])
        .map((id) => `connector ${id} does not exist`),
    ].map((error) => `junction ${junctionId} connector ${index}: ${error}`);
  });
}

function junctionErrors(
  level: Level,
  junction: Junction,
  index: number,
): string[] {
  const unknown = (id: number): boolean => !level.segments[id];
  return [
    ...(junction.id === index ? [] : [`its id is ${junction.id}`]),
    ...junction.exits
      .flatMap((exits) => [exits.from, ...exits.to])
      .filter(unknown)
      .map((id) => `its exits name segment ${id}, which does not exist`),
    ...junction.exits
      .filter(
        ({ straight, to }) =>
          straight !== null && (straight < 0 || straight >= to.length),
      )
      .map(
        (exits) =>
          `the default exit of segment ${exits.from} is not one of its exits`,
      ),
    ...(junction.lights?.phases ?? [])
      .filter((phase) => unknown(phase.segmentId))
      .map(
        (phase) =>
          `a light phase names segment ${phase.segmentId}, which does not exist`,
      ),
  ].map((error) => `junction ${index}: ${error}`);
}

function placedErrors(
  level: Level,
  name: string,
  placed: Range & { segmentId: number; lane?: number },
): string[] {
  const segment = level.segments[placed.segmentId];
  if (!segment) return [`${name}: segment ${placed.segmentId} does not exist`];
  return [
    ...(placed.lane !== undefined && noLane(segment, placed.lane)
      ? [`${name}: segment ${segment.id} has no lane ${placed.lane}`]
      : []),
    ...(outside(segment, placed)
      ? [`${name}: it lies outside segment ${placed.segmentId}`]
      : []),
  ];
}

export function referenceErrors(level: Level): string[] {
  const { start } = level;
  return [
    ...level.segments.flatMap((segment, index) =>
      segmentErrors(level, segment, index),
    ),
    ...level.junctions.flatMap((junction, index) => [
      ...junctionErrors(level, junction, index),
      ...connectorErrors(level, junction, index),
    ]),
    ...level.crossings.flatMap((crossing, index) =>
      placedErrors(level, `crossing ${index}`, crossing),
    ),
    ...placedErrors(level, "start", {
      ...start,
      from: start.pos,
      to: start.pos,
    }),
    ...placedErrors(level, "goal", level.goal),
    ...level.guide
      .filter((id) => !level.segments[id])
      .map((id) => `guide: segment ${id} does not exist`),
    ...level.traffic.flatMap((spawn, index) =>
      placedErrors(level, `traffic ${index}`, {
        ...spawn,
        from: spawn.pos,
        to: spawn.pos,
      }),
    ),
  ];
}
