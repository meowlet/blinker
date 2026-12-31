import type { LevelSource, NodeSource, RoadSource } from "../build/source";

type Spawn = LevelSource["traffic"][number];

function turnaround(id: string, x: number, y: number): NodeSource {
  return { id, at: [x, y], control: "turnaround" };
}

function road(
  id: string,
  from: string,
  to: string,
  limitKmh: number,
  detail: Partial<RoadSource> = {},
): RoadSource {
  return { id, from, to, lanes: [1, 1], limitKmh, ...detail };
}

const NODES: NodeSource[] = [
  turnaround("S0", 0, -140),
  { id: "N2", at: [0, 0], control: "none" },
  turnaround("W2", -60, 0),
  {
    id: "N4",
    at: [230, 0],
    control: "lights",
    lightSeconds: { green: 6, yellow: 3.5 },
  },
  turnaround("E4", 305, 0),
  turnaround("S4", 230, -75),
  { id: "N6", at: [230, 165], control: "roundabout", radiusM: 30 },
  turnaround("E6", 315, 165),
  turnaround("N6x", 230, 250),
  { id: "C8", at: [25, 165], control: "none" },
  {
    id: "N9",
    at: [-25, 60],
    control: "priority",
    priorityRoad: ["major-e", "major-w"],
  },
  turnaround("E9", 50, 60),
  {
    id: "N10",
    at: [-130, 60],
    control: "lights",
    lightSeconds: { green: 3, yellow: 3.5 },
  },
  turnaround("X10a", -205, 60),
  turnaround("X10b", -183, 113),
  turnaround("X10c", -183, 7),
  turnaround("N11", -130, -44),
];

const ROADS: RoadSource[] = [
  road("depot", "S0", "N2", 40, {
    kerbM: [{ direction: "forward", from: 0, to: 45 }],
  }),
  road("no-entry", "N2", "W2", 40, { noEntryFrom: "from" }),
  road("avenue", "N2", "N4", 60, {
    lanes: [2, 2],
    median: true,
    laneArrows: {
      forward: [
        ["uturn", "left"],
        ["straight", "right"],
      ],
    },
  }),
  road("east4", "N4", "E4", 50),
  road("south4", "N4", "S4", 50),
  road("merge", "N4", "N6", 50, {
    lanes: [2, 1],
    laneEnd: { direction: "forward", lane: 1, atM: 60 },
  }),
  road("east6", "N6", "E6", 50),
  road("north6", "N6", "N6x", 50),
  road("highway", "N6", "C8", 80, { centreSolidM: [[90, 156]] }),
  road("bend", "C8", "N9", 40, {
    arc: { radiusM: 50, side: "left", safeKmh: 30 },
  }),
  road("major-e", "N9", "E9", 50),
  road("major-w", "N9", "N10", 50),
  road("x10a", "N10", "X10a", 40),
  road("x10b", "N10", "X10b", 40),
  road("x10c", "N10", "X10c", 40),
  road("delivery", "N10", "N11", 60, {
    lanes: [2, 2],
    median: true,
    kerbM: [
      { direction: "backward", from: 0, to: 20, noStopping: true },
      { direction: "backward", from: 20, to: 70 },
    ],
  }),
];

const BUS: Spawn = {
  atSecond: 17,
  road: "avenue",
  direction: "forward",
  lane: 1,
  atM: 25,
  kmh: 25,
  exits: [2],
};

const TURNING_BACK: Spawn = {
  atSecond: 21,
  road: "avenue",
  direction: "forward",
  lane: 0,
  atM: 100,
  kmh: 50,
  exits: [0, 1],
};

const TRUCK: Spawn = {
  atSecond: 79,
  road: "highway",
  direction: "forward",
  lane: 0,
  atM: 30,
  kmh: 40,
  exits: [1, 1],
};

const ONCOMING: Spawn[] = [43, 82, 88].map((atSecond) => ({
  atSecond,
  road: "highway",
  direction: "backward",
  lane: 0,
  atM: 5,
  kmh: 60,
  exits: [0, 0, 1],
}));

const CROSSING_EVERY_S = 12;
const CROSSING_FROM_S = 48;
const CROSSING_UNTIL_S = 132;

const CROSSING: Spawn[] = Array.from(
  {
    length:
      Math.floor((CROSSING_UNTIL_S - CROSSING_FROM_S) / CROSSING_EVERY_S) + 1,
  },
  (_, index) => ({
    atSecond: CROSSING_FROM_S + index * CROSSING_EVERY_S,
    road: "major-e",
    direction: "backward",
    lane: 0,
    atM: 5,
    kmh: 50,
    exits: [1, 3],
  }),
);

export const testTownSource: LevelSource = {
  id: "test-town",
  parSeconds: 190,
  nodes: NODES,
  roads: ROADS,
  crossings: [
    {
      road: "depot",
      atM: 75,
      widthM: 4,
      periodS: 20,
      offsetS: 3,
      waitS: 3,
      crossS: 6,
    },
  ],
  traffic: [BUS, TRUCK, ...ONCOMING, ...CROSSING, TURNING_BACK],
  start: { road: "depot", direction: "forward", atM: 20 },
  goal: { road: "delivery", direction: "backward", fromM: 25, toM: 60 },
  guide: ["depot", "avenue", "merge", "highway", "bend", "major-w", "delivery"],
};
