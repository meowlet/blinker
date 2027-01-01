export const SIM_VERSION = 21;

export const COMMANDS = [
  "throttle",
  "brake",
  "emergencyBrake",
  "signalLeft",
  "signalRight",
  "laneLeft",
  "laneRight",
  "exitLeft",
  "exitRight",
] as const;

export type Command = (typeof COMMANDS)[number];

export type InputEvent = {
  tick: number;
  command: Command;
  kind: "press" | "release";
};

export type Replay = {
  levelId: string;
  simVersion: number;
  seed: number;
  events: [number, number, 0 | 1][];
};
