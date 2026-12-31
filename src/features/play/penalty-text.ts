import type { RunState } from "@/game/sim/run-state";
import type { BonusCode, PenaltyCode } from "@/game/sim/tuning";

export type EndStatus = Exclude<RunState["status"], "running">;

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

export const PENALTY_HINT: Record<PenaltyCode, string> = {
  NO_SIGNAL: "Bật xi nhan trước khi chuyển làn hoặc rẽ.",
  LATE_SIGNAL: "Bật xi nhan ít nhất 1 giây trước khi chuyển làn hoặc rẽ.",
  WRONG_SIGNAL: "Rẽ bên nào thì bật xi nhan bên đó.",
  SIGNAL_NO_TURN: "Đi thẳng thì không bật xi nhan.",
  WRONG_LANE: "Vào đúng làn của hướng mình đi trước khi tới giao lộ.",
  SOLID_LINE: "Vạch liền: không chuyển làn, không đè lên vạch.",
  SPEEDING: "Giữ tốc độ không quá số ghi trên biển.",
  CARGO_CURVE: "Giảm tốc trước khi vào cua.",
  CARGO_EMERGENCY: "Phanh sớm và đều, đừng để phải phanh gấp.",
  YELLOW_LIGHT: "Đèn vàng: dừng lại nếu còn kịp dừng.",
  RED_LIGHT: "Đèn đỏ: dừng trước vạch dừng.",
  NO_ENTRY: "Không đi vào đường có biển cấm.",
  BAD_STOP: "Không dừng, đỗ ở đoạn có biển cấm.",
  NO_YIELD: "Giảm tốc và nhường đường.",
};

export const BONUS_TEXT: Record<BonusCode, string> = {
  ROUNDABOUT_SIGNAL: "Xi nhan đủ ở vòng xuyến",
};

export const BONUS_HINT: Record<BonusCode, string> = {
  ROUNDABOUT_SIGNAL: "Xi nhan cả khi vào và khi ra.",
};

export const END_TEXT: Record<EndStatus, string> = {
  delivered: "Đã giao hàng",
  crashed: "Va chạm, hủy đơn",
  voided: "Hủy đơn",
  timedOut: "Hết giờ giao",
};

export const END_REASON: Record<Exclude<EndStatus, "delivered">, string> = {
  crashed: "Xe đã va chạm. Đơn bị hủy, lượt này không tính điểm.",
  voided: "Xe đi ngược chiều. Đơn bị hủy, lượt này không tính điểm.",
  timedOut: "Quá hạn giao hàng. Lượt này không tính điểm.",
};

export const STAR_TEXT = [
  "Giao tới nơi",
  "Kịp hạn giao",
  "Và không bị phạt",
] as const;
