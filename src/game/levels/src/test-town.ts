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
    lightSeconds: {
      green: 3,
      yellow: 3.5,
      greenFor: { avenue: 18 },
      startS: 2.5,
    },
  },
  turnaround("E4", 330, -15),
  turnaround("S4", 230, -125),
  { id: "N6", at: [230, 165], control: "roundabout", radiusM: 30 },
  turnaround("E6", 375, 165),
  turnaround("N6x", 230, 315),
  { id: "C8", at: [-205, 165], control: "none" },
  {
    id: "N9",
    at: [-325, 30],
    control: "priority",
    priorityRoad: ["bend", "major-w"],
  },
  turnaround("E9", -190, 30),
  {
    id: "N10",
    at: [-450, 30],
    control: "priority",
    priorityRoad: ["major-w", "x10a"],
  },
  turnaround("X10a", -590, 30),
  turnaround("X10b", -450, 120),
  turnaround("N11", -450, -74),
];

const HIGHWAY_M = 401;
const BEND_SLOW_M = 75;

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
  road("east6", "N6", "E6", 50, { lanes: [1, 2] }),
  road("north6", "N6", "N6x", 50),
  road("highway", "N6", "C8", 80, {
    lanes: [2, 1],
    centreSolidM: [[0, HIGHWAY_M]],
    laneArrows: { forward: [["straight"], ["straight"]] },
    limitZonesM: [
      { direction: "forward", fromM: HIGHWAY_M - BEND_SLOW_M, kmh: 50 },
    ],
  }),
  road("bend", "C8", "N9", 50, {
    lanes: [2, 1],
    laneArrows: { forward: [["uturn", "left", "right"], ["right"]] },
    arc: { radiusM: 120, side: "left", safeKmh: 50 },
  }),
  road("major-e", "N9", "E9", 50),
  road("major-w", "N9", "N10", 60, {
    lanes: [2, 1],
    laneArrows: {
      forward: [
        ["left", "straight"],
        ["straight", "right"],
      ],
    },
  }),
  road("x10a", "N10", "X10a", 40),
  road("x10b", "N10", "X10b", 40),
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
  parSeconds: 170,
  nodes: NODES,
  roads: ROADS,
  crossings: [
    {
      road: "depot",
      atM: 122,
      widthM: 4,
      periodS: 20,
      offsetS: 13,
      waitS: 3,
      crossS: 6,
    },
  ],
  traffic: TOWN_TRAFFIC,
  start: { road: "depot", direction: "forward", atM: 62 },
  goal: { road: "delivery", direction: "backward", fromM: 25, toM: 60 },
  guide: ["depot", "avenue", "merge", "highway", "bend", "major-w", "delivery"],
};
