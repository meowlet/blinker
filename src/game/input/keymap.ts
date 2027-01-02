import type { Command } from "@/game/sim/commands";

export const KEYMAP: Record<string, Command> = {
  KeyW: "throttle",
  KeyS: "brake",
  Space: "emergencyBrake",
  KeyQ: "signalLeft",
  KeyE: "signalRight",
  KeyA: "laneLeft",
  KeyD: "laneRight",
  ArrowLeft: "exitLeft",
  ArrowRight: "exitRight",
};
