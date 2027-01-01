import type { LevelSource, NodeSource, RoadSource } from "../build/source";
import { TOWN_TRAFFIC } from "./test-town-traffic";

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
  turnaround("S0", 0, -195),
  { id: "N2", at: [0, -15], control: "none" },
  turnaround("W2", -84, -15),
  {
    id: "N4",
    at: [230, -15],
    control: "lights",
    lightSeconds: { green: 6, yellow: 3.5, startS: 16 },
  },
  turnaround("E4", 330, -15),
  turnaround("S4", 230, -125),
  { id: "N6", at: [230, 165], control: "roundabout", radiusM: 30 },
  turnaround("E6", 375, 165),
  turnaround("N6x", 230, 315),
  { id: "C8", at: [25, 165], control: "none" },
  {
    id: "N9",
    at: [-25, 60],
    control: "priority",
    priorityRoad: ["major-e", "major-w"],
  },
  turnaround("E9", 110, 60),
  {
    id: "N10",
    at: [-150, 60],
    control: "lights",
    lightSeconds: {
      green: 3,
      yellow: 3.5,
      greenFor: { "major-w": 10 },
      startS: 19,
    },
  },
  turnaround("X10a", -260, 60),
  turnaround("X10b", -150, 150),
  turnaround("X10c", -235, -25),
  turnaround("N11", -150, -44),
];

const HIGHWAY_M = 156;
const BEND_SLOW_M = 84;

const ROADS: RoadSource[] = [
  road("depot", "S0", "N2", 40, {
    kerbM: [{ direction: "forward", from: 30, to: 87 }],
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
  road("highway", "N6", "C8", 80, {
    centreSolidM: [[0, HIGHWAY_M]],
    limitZonesM: [
      { direction: "forward", fromM: HIGHWAY_M - BEND_SLOW_M, kmh: 30 },
    ],
  }),
  road("bend", "C8", "N9", 30, {
    arc: { radiusM: 50, side: "left", safeKmh: 30 },
  }),
  road("major-e", "N9", "E9", 50),
  road("major-w", "N9", "N10", 60),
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

export const testTownSource: LevelSource = {
  id: "test-town",
  parSeconds: 190,
  nodes: NODES,
  roads: ROADS,
  crossings: [
    {
      road: "depot",
      atM: 122,
      widthM: 4,
      periodS: 20,
      offsetS: 4,
      waitS: 3,
      crossS: 6,
    },
  ],
  traffic: TOWN_TRAFFIC,
  start: { road: "depot", direction: "forward", atM: 62 },
  goal: { road: "delivery", direction: "backward", fromM: 25, toM: 60 },
  guide: ["depot", "avenue", "merge", "highway", "bend", "major-w", "delivery"],
};
