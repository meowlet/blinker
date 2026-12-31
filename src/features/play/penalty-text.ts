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
  YELLOW_LIGHT: "Vượt đèn vàng khi còn kịp dừng",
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
  voided: "Hủy đơn",
  timedOut: "Hết giờ giao",
};
