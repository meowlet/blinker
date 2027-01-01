import type { Turn, VehicleKind } from "@/game/sim/level";

export type Direction = "forward" | "backward";

export type NodeSource = {
  id: string;
  at: [number, number];
  control: "none" | "lights" | "priority" | "roundabout" | "turnaround";
  radiusM?: number;
  priorityRoad?: [string, string];
  lightSeconds?: {
    green: number;
    yellow: number;
    greenFor?: Record<string, number>;
    startS?: number;
  };
};

export type RoadSource = {
  id: string;
  from: string;
  to: string;
  lanes: [number, number];
  median?: boolean;
  limitKmh: number;
  noEntryFrom?: "from" | "to";
  limitZonesM?: { direction: Direction; fromM: number; kmh: number }[];
  arc?: { radiusM: number; side: "left" | "right"; safeKmh: number };
  laneEnd?: { direction: Direction; lane: number; atM: number };
  centreSolidM?: [number, number][];
  lineSolidBeforeJunctionM?: number;
  laneArrows?: Partial<Record<Direction, Turn[][]>>;
  kerbM?: {
    direction: Direction;
    from: number;
    to: number;
    noStopping?: boolean;
  }[];
};

export type LevelSource = {
  id: string;
  parSeconds: number;
  grip?: number;
  nodes: NodeSource[];
  roads: RoadSource[];
  crossings: {
    road: string;
    atM: number;
    widthM: number;
    periodS: number;
    offsetS: number;
    waitS: number;
    crossS: number;
  }[];
  traffic: {
    kind?: VehicleKind;
    atSecond: number;
    road: string;
    direction: Direction;
    lane: number;
    atM: number;
    kmh: number;
    exits: number[];
  }[];
  start: { road: string; direction: Direction; atM: number };
  goal: { road: string; direction: Direction; fromM: number; toM: number };
  guide: string[];
};

export const STOP_LINE_M = 12;
export const SOLID_BEFORE_JUNCTION_M = 30;
export const TURN_SAFE_KMH = 30;
export const UTURN_SAFE_KMH = 15;
export const RING_SAFE_KMH = 30;
export const RING_LANES = 2;
export const RING_RADIUS_M = 20;
export const RING_HALF_GAP_M = 6;
export const LIGHT_SECONDS = { green: 8, yellow: 3 };
export const MIN_SEGMENT_M = 20;
export const CONFLICT_GAP_MM = 2_000;
