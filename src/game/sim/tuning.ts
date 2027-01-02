import { kmh, metres } from "./units";

export const ACCEL = 200;
export const BRAKE_MIN = 180;
export const BRAKE_MAX = 360;
export const BRAKE_RAMP_TICKS = 40;
export const EMERGENCY_BRAKE = 540;
export const AUTO_STOP_DECEL = 240;
export const MAX_SPEED = kmh(90);
export const CRUISE_STEP = kmh(10);
export const CRUISE_SNAP = 4_000;
export const CRUISE_SETTLE = 100;
export const STOP_BELOW = kmh(5);
export const LANE_CHANGE_TICKS = 60;
export const LANE_WISH_TICKS = 30;
export const SIGNAL_MIN_TICKS = 60;
export const SPEEDING_MARGIN = kmh(4);
export const SPEEDING_TICKS = 72;
export const SPEEDING_REPEAT_TICKS = 120;
export const CARGO_CURVE_GRACE_TICKS = 24;
export const CARGO_CURVE_REPEAT_TICKS = 120;
export const KERB_MAX_SPEED = kmh(20);
export const BAD_STOP_TICKS = 60;
export const CAR_LENGTH = metres(4.5);
export const FOLLOW_GAP = metres(5);
export const CAR_CLEARANCE_MM = 2200;
export const YIELD_GAP_TICKS = 120;
export const NPC_YIELD_GAP_TICKS = 300;
export const NPC_HELD_UNDER = kmh(10);
export const NPC_LANE_MIN_SPEED = kmh(20);
export const NPC_LANE_END_CLEAR = metres(60);
export const NPC_LANE_SIGNAL_TICKS = SIGNAL_MIN_TICKS;
export const NPC_LANE_WAIT_TICKS = 300;
export const NPC_LANE_REST_TICKS = 600;
export const NPC_LEFT_LANE_MIN_CRUISE = kmh(60);
export const SIGNAL_AHEAD_M = 30;
export const YELLOW_REACTION_TICKS = 45;
export const CROSSING_REACTION_TICKS = 45;

export type PenaltyCode =
  | "NO_SIGNAL"
  | "LATE_SIGNAL"
  | "WRONG_SIGNAL"
  | "SIGNAL_NO_TURN"
  | "WRONG_LANE"
  | "SOLID_LINE"
  | "SPEEDING"
  | "CARGO_CURVE"
  | "CARGO_EMERGENCY"
  | "YELLOW_LIGHT"
  | "RED_LIGHT"
  | "NO_ENTRY"
  | "BAD_STOP"
  | "NO_YIELD";

export const PENALTY_SECONDS: Record<PenaltyCode, number> = {
  NO_SIGNAL: 3,
  LATE_SIGNAL: 3,
  WRONG_SIGNAL: 3,
  SIGNAL_NO_TURN: 3,
  WRONG_LANE: 3,
  SOLID_LINE: 5,
  SPEEDING: 5,
  CARGO_CURVE: 5,
  CARGO_EMERGENCY: 3,
  YELLOW_LIGHT: 30,
  RED_LIGHT: 30,
  NO_ENTRY: 10,
  BAD_STOP: 10,
  NO_YIELD: 30,
};

export type BonusCode = "ROUNDABOUT_SIGNAL";

export const BONUS_SECONDS: Record<BonusCode, number> = {
  ROUNDABOUT_SIGNAL: 2,
};
