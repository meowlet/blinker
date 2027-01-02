export const CUE_IDS = [
  "signalTick",
  "signalTock",
  "laneStart",
  "laneBarred",
  "overLimit",
  "screech",
  "cargoShift",
  "fineSmall",
  "fineMedium",
  "fineLarge",
  "bonus",
  "turnNow",
  "turnUnset",
  "crash",
  "runFailed",
  "delivered",
  "star1",
  "star2",
  "star3",
  "uiPause",
  "uiResume",
  "uiRestart",
] as const;

export type CueId = (typeof CUE_IDS)[number];

export type Cue = { id: CueId; delayMs: number };
export type BedLevels = { road: number; brake: number };
export type SoundStatus = "locked" | "on" | "failed";

export type SoundOutput = {
  play(cue: Cue): void;
  setBeds(levels: BedLevels): void;
  duck(ms: number): void;
  setWorldHeld(held: boolean): void;
  setMuted(muted: boolean): void;
  stopAll(): void;
  destroy(): void;
};

export const CUE_PRIORITY: Record<CueId, number> = {
  crash: 1,
  runFailed: 1,
  delivered: 1,
  star1: 1,
  star2: 1,
  star3: 1,
  fineLarge: 2,
  fineMedium: 3,
  fineSmall: 4,
  bonus: 5,
  screech: 6,
  cargoShift: 6,
  laneBarred: 7,
  overLimit: 8,
  turnNow: 9,
  turnUnset: 9,
  laneStart: 10,
  uiPause: 11,
  uiResume: 11,
  uiRestart: 11,
  signalTick: 12,
  signalTock: 12,
};

export const CUE_GAP_TICKS: Partial<Record<CueId, number>> = {
  overLimit: 180,
  turnNow: 120,
  turnUnset: 120,
};

export const FRAME_CUE_LIMIT = 3;
export const DUCK_MS = 600;
export const CAUSE_FIRST_MS = 150;
export const STAR_FIRST_MS = 400;
export const STAR_STEP_MS = 220;
