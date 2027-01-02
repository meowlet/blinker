import {
  STOP_LINE_M,
  type LevelSource,
  type NodeSource,
  type RoadSource,
} from "../build/source";

const ARM_M = 300;

function turnaround(id: string, x: number, y: number): NodeSource {
  return { id, at: [x, y], control: "turnaround" };
}

function fourArms(centre: NodeSource, lanes: number): LevelSource {
  const road = (id: string, from: string, to: string): RoadSource => ({
    id,
    from,
    to,
    lanes: [lanes, lanes],
    limitKmh: 50,
  });
  return {
    id: centre.control,
    parSeconds: 90,
    nodes: [
      centre,
      turnaround("s", 0, -ARM_M),
      turnaround("w", -ARM_M, 0),
      turnaround("n", 0, ARM_M),
      turnaround("e", ARM_M, 0),
    ],
    roads: [
      {
        ...road("south", "s", "c"),
        kerbM: [{ direction: "forward", from: 0, to: 60 }],
      },
      road("west", "c", "w"),
      {
        ...road("north", "c", "n"),
        kerbM: [{ direction: "forward", from: 100, to: 250 }],
      },
      road("east", "c", "e"),
    ],
    crossings: [],
    traffic: [],
    start: { road: "south", direction: "forward", atM: 20 },
    goal: { road: "north", direction: "forward", fromM: 150, toM: 200 },
    guide: ["south", "north"],
  };
}

export function straightRoad(
  o: {
    lengthM?: number;
    lanes?: number;
    limitKmh?: number;
    median?: boolean;
  } = {},
): LevelSource {
  const { lengthM = 1000, lanes = 2, limitKmh = 50, median = false } = o;
  const driveM = lengthM - 2 * STOP_LINE_M;
  return {
    id: "straight-road",
    parSeconds: 120,
    nodes: [turnaround("a", 0, 0), turnaround("b", 0, lengthM)],
    roads: [
      {
        id: "main",
        from: "a",
        to: "b",
        lanes: [lanes, lanes],
        median,
        limitKmh,
        kerbM: [
          { direction: "forward", from: 0, to: 60 },
          { direction: "forward", from: driveM - 120, to: driveM - 40 },
        ],
      },
    ],
    crossings: [],
    traffic: [],
    start: { road: "main", direction: "forward", atM: 20 },
    goal: {
      road: "main",
      direction: "forward",
      fromM: driveM - 100,
      toM: driveM - 60,
    },
    guide: ["main"],
  };
}

export function crossroads(o: { lights?: boolean } = {}): LevelSource {
  const control = o.lights ? "lights" : "none";
  const source = fourArms({ id: "c", at: [0, 0], control }, 2);
  return { ...source, id: "crossroads" };
}

export function teeJunction(): LevelSource {
  const road = (id: string, from: string, to: string): RoadSource => ({
    id,
    from,
    to,
    lanes: [1, 1],
    limitKmh: 50,
  });
  return {
    id: "tee-junction",
    parSeconds: 90,
    nodes: [
      { id: "c", at: [0, 0], control: "none" },
      turnaround("s", 0, -ARM_M),
      turnaround("w", -ARM_M, 0),
      turnaround("e", ARM_M, 0),
    ],
    roads: [
      {
        ...road("stem", "s", "c"),
        kerbM: [{ direction: "forward", from: 0, to: 60 }],
      },
      road("west", "c", "w"),
      {
        ...road("east", "c", "e"),
        kerbM: [{ direction: "forward", from: 100, to: 250 }],
      },
    ],
    crossings: [],
    traffic: [],
    start: { road: "stem", direction: "forward", atM: 20 },
    goal: { road: "east", direction: "forward", fromM: 150, toM: 200 },
    guide: ["stem", "east"],
  };
}

export function roundabout(): LevelSource {
  const centre: NodeSource = {
    id: "c",
    at: [0, 0],
    control: "roundabout",
    radiusM: 20,
  };
  return { ...fourArms(centre, 2), id: "roundabout" };
}
