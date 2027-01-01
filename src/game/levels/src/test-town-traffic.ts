import { flowSpawns, type Flow, type Spawn } from "./flows";

export const TRAFFIC_UNTIL_S = 380;

const AT_LIMIT_KMH = 80;
const SOURCE_AT_M = 5;

type Source = Pick<Flow, "road" | "direction"> & Partial<Flow>;

function flow(
  source: Source,
  everyS: number,
  fromS: number,
  seed: number,
  exits: number[][],
): Flow {
  return {
    lane: 0,
    atM: SOURCE_AT_M,
    kmh: AT_LIMIT_KMH,
    jitterS: 2,
    untilS: TRAFFIC_UNTIL_S,
    ...source,
    everyS,
    fromS,
    seed,
    exits,
  };
}

const DEPOT: Source = { road: "depot", direction: "forward" };
const NO_ENTRY: Source = { road: "no-entry", direction: "backward" };
const SOUTH_4: Source = { road: "south4", direction: "backward" };
const EAST_6: Source = { road: "east6", direction: "backward" };
const NORTH_6: Source = { road: "north6", direction: "backward" };
const MAJOR_E: Source = { road: "major-e", direction: "backward" };
const X10A: Source = { road: "x10a", direction: "backward" };
const DELIVERY_BACK: Source = { road: "delivery", direction: "backward" };

const AVENUE_BACK: Source = { road: "avenue", direction: "backward" };

export const BUS_KMH = 25;
export const LORRY_KMH = 45;

function placed(source: Source, atM: number, kmh: number, exits: number[]) {
  const [spawn] = flowSpawns({
    ...flow({ ...source, atM, kmh, jitterS: 0, untilS: 0 }, 60, 0, 0, [exits]),
  });
  return spawn ? [spawn] : [];
}

export const TOWN_PLACED: Spawn[] = [
  ...placed(AVENUE_BACK, 150, 50, [1]),
  ...placed({ ...AVENUE_BACK, lane: 1 }, 110, 50, [1]),
  ...placed({ ...DEPOT, kind: "bus" }, 130, BUS_KMH, [2, 2]),
];

export const TOWN_FLOWS: Flow[] = [
  flow({ ...DEPOT, kmh: 50 }, 12, 11, 2, [
    [2, 2],
    [2, 3],
  ]),
  flow(NO_ENTRY, 10, 12, 3, [
    [1, 1, 0, 1],
    [1, 1, 0, 0, 1],
    [1, 1, 0, 1],
    [1, 0, 1],
  ]),
  flow(SOUTH_4, 30, 13, 4, [[2, 0, 1]]),
  flow(EAST_6, 16, 14, 81, [
    [0, 0, 0, 1, 2],
    [0, 1],
  ]),
  flow({ ...EAST_6, kind: "lorry", kmh: LORRY_KMH }, 8, 10, 31, [
    [0, 0, 1, 1, 2, 3],
    [0, 0, 1, 1, 2, 3],
    [0, 0, 1, 1, 2, 2],
  ]),
  flow(NORTH_6, 24, 12, 73, [[0, 0, 1, 2]]),
  flow(MAJOR_E, 7, 17, 42, [
    [1, 1, 0, 3, 2],
    [1, 1, 0, 3, 2],
    [1, 1, 0, 3, 2],
    [2, 1, 0, 0, 1],
  ]),
  flow(X10A, 16, 11, 8, [
    [2, 2],
    [2, 1, 1, 0, 0, 1],
  ]),
  flow(DELIVERY_BACK, 20, 10, 5, [[3, 2]]),
];

export function townTraffic(flows: Flow[] = TOWN_FLOWS): Spawn[] {
  return [...TOWN_PLACED, ...flows.flatMap(flowSpawns)];
}

export const TOWN_TRAFFIC: Spawn[] = townTraffic();
