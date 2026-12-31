import type { RunState } from "@/game/sim/run-state";
import type { BonusCode, PenaltyCode } from "@/game/sim/tuning";

export const PENALTY_TEXT: Record<PenaltyCode, string> = {
  NO_SIGNAL: "Không xi nhan",
  LATE_SIGNAL: "Xi nhan quá trễ",
  WRONG_SIGNAL: "Xi nhan sai bên",
  SIGNAL_NO_TURN: "Xi nhan nhưng đi thẳng",
  WRONG_LANE: "Đi sai làn",
  SOLID_LINE: "Đè vạch liền",
  SPEEDING: "Quá tốc độ",
  CARGO_CURVE: "Vào cua nhanh, hàng bị xô",
  CARGO_EMERGENCY: "Phanh gấp, hàng bị xô",
  YELLOW_LIGHT: "Vượt đèn vàng",
  RED_LIGHT: "Vượt đèn đỏ",
  NO_ENTRY: "Đi vào đường cấm",
  BAD_STOP: "Dừng đỗ sai chỗ",
  NO_YIELD: "Không nhường đường",
};

export const BONUS_TEXT: Record<BonusCode, string> = {
  ROUNDABOUT_SIGNAL: "Xi nhan đủ ở vòng xuyến",
};

export const END_TEXT: Record<
  Exclude<RunState["status"], "running">,
  string
> = {
  delivered: "Đã giao hàng",
  crashed: "Va chạm, hủy đơn",
  voided: "Đi ngược chiều, hủy đơn",
  timedOut: "Hết giờ giao",
};

const SECONDS_PER_MINUTE = 60;
const MS_PER_TENTH = 100;

export function clockText(seconds: number): string {
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest < 10 ? "0" : ""}${rest}`;
}

export function secondsText(ms: number): string {
  const tenths = Math.round(Math.abs(ms) / MS_PER_TENTH);
  return `${ms < 0 ? "−" : ""}${Math.floor(tenths / 10)},${tenths % 10} giây`;
}
