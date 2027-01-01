import type { Command } from "./commands";
import { segmentOf, type Level } from "./level";
import { defaultExit } from "./exits";
import type { BonusCode, PenaltyCode } from "./tuning";

export type Place =
  | { kind: "segment"; id: number; lane: number; pos: number }
  | { kind: "connector"; id: number; junctionId: number; pos: number };

export type Vehicle = { place: Place; speed: number; via: number | null };

export type Car = Vehicle & {
  signal: "off" | "left" | "right";
  signalTicks: number;
  laneChange: { to: number; ticksLeft: number; solidCrossed: boolean } | null;
  laneWish: { side: "left" | "right"; ticksLeft: number } | null;
  exit: number | null;
  brakeTicks: number;
  speedingTicks: number;
  curveTicks: number;
  barredTicks: number;
  couldStopOnYellow: boolean | null;
  couldStopForCrossing: boolean | null;
};

export type LaneIntent = { side: "left" | "right"; ticksLeft: number };

export type Npc = Vehicle & {
  spawn: number;
  exitIndex: number;
  couldStopOnYellow: boolean | null;
  laneChange: Car["laneChange"];
  laneIntent: LaneIntent | null;
  laneRest: number;
};

export type RunState = {
  tick: number;
  status: "running" | "delivered" | "crashed" | "voided" | "timedOut";
  car: Car;
  npcs: Npc[];
  waiting: number[];
  held: Command[];
  penalties: { code: PenaltyCode; tick: number }[];
  bonuses: { code: BonusCode; tick: number }[];
};

export function initialState(level: Level): RunState {
  const { segmentId, pos } = level.start;
  return {
    tick: 0,
    status: "running",
    car: {
      place: {
        kind: "segment",
        id: segmentId,
        lane: segmentOf(level, segmentId).lanes,
        pos,
      },
      speed: 0,
      via: null,
      signal: "off",
      signalTicks: 0,
      laneChange: null,
      laneWish: null,
      exit: defaultExit(level, segmentId),
      brakeTicks: 0,
      speedingTicks: 0,
      curveTicks: 0,
      barredTicks: -1,
      couldStopOnYellow: null,
      couldStopForCrossing: null,
    },
    npcs: [],
    waiting: [],
    held: [],
    penalties: [],
    bonuses: [],
  };
}
