export type Turn = "left" | "straight" | "right" | "uturn";

export type Range = { from: number; to: number };

export type Segment = {
  id: number;
  length: number;
  lanes: number;
  from: number;
  to: number;
  oppositeId: number | null;
  median: boolean;
  noEntry: boolean;
  ring: boolean;
  limits: { from: number; mkmh: number }[];
  solid: (Range & { boundary: number })[];
  laneEnds: { lane: number; at: number }[];
  curves: (Range & { safeMkmh: number })[];
  kerb: (Range & { noStopping: boolean })[];
  shape: [number, number][];
};

export type Connector = {
  id: number;
  from: number;
  fromLane: number;
  to: number;
  toLane: number;
  length: number;
  turn: Turn;
  legal: boolean;
  safeMkmh: number;
  yieldTo: number[];
  conflicts: number[];
  shape: [number, number][];
};

export type LightPhase = {
  segmentId: number;
  offset: number;
  green: number;
  yellow: number;
  red: number;
};

export type Junction = {
  id: number;
  roundabout: boolean;
  connectors: Connector[];
  exits: { from: number; to: number[]; straight: number | null }[];
  lights: { offset: number; phases: LightPhase[] } | null;
};

export type Crossing = Range & {
  segmentId: number;
  period: number;
  offset: number;
  wait: number;
  cross: number;
};

export type VehicleKind = "car" | "lorry" | "bus";

export type TrafficSpawn = {
  kind?: VehicleKind;
  tick: number;
  segmentId: number;
  lane: number;
  pos: number;
  mkmh: number;
  exits: number[];
};

export type Level = {
  id: string;
  version: number;
  parTicks: number;
  grip: number;
  segments: Segment[];
  junctions: Junction[];
  crossings: Crossing[];
  traffic: TrafficSpawn[];
  start: { segmentId: number; pos: number };
  goal: Range & { segmentId: number };
  guide: number[];
};

export function segmentOf(level: Level, id: number): Segment {
  const segment = level.segments[id];
  if (!segment) throw new Error(`no segment ${id}`);
  return segment;
}

export function junctionOf(level: Level, id: number): Junction {
  const junction = level.junctions[id];
  if (!junction) throw new Error(`no junction ${id}`);
  return junction;
}

export function connectorOf(junction: Junction, id: number): Connector {
  const connector = junction.connectors[id];
  if (!connector)
    throw new Error(`no connector ${id} at junction ${junction.id}`);
  return connector;
}
