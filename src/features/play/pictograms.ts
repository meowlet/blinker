import { ASSETS, type AssetId } from "@/game/assets/asset-ids";
import type { BonusCode, PenaltyCode } from "@/game/sim/tuning";

import type { EndStatus } from "./penalty-text";

export function assetUrl(id: AssetId): string {
  return `/assets/${ASSETS[id].file}`;
}

const PENALTY_ICON: Record<PenaltyCode, AssetId> = {
  NO_SIGNAL: "icon-penalty-no-signal",
  LATE_SIGNAL: "icon-penalty-late-signal",
  WRONG_SIGNAL: "icon-penalty-wrong-signal",
  SIGNAL_NO_TURN: "icon-penalty-signal-no-turn",
  WRONG_LANE: "icon-penalty-wrong-lane",
  SOLID_LINE: "icon-penalty-solid-line",
  SPEEDING: "icon-penalty-speeding",
  CARGO_CURVE: "icon-penalty-cargo-curve",
  CARGO_EMERGENCY: "icon-penalty-cargo-emergency",
  YELLOW_LIGHT: "icon-penalty-yellow-light",
  RED_LIGHT: "icon-penalty-red-light",
  NO_ENTRY: "sign-p-102",
  BAD_STOP: "sign-p-130",
  NO_YIELD: "icon-penalty-no-yield",
};

const BONUS_ICON: Record<BonusCode, AssetId> = {
  ROUNDABOUT_SIGNAL: "icon-bonus-roundabout-signal",
};

const END_ICON: Record<EndStatus, AssetId> = {
  delivered: "icon-delivered",
  crashed: "icon-crashed",
  voided: "icon-voided",
  timedOut: "icon-timed-out",
};

const LIMIT_SIGN: Partial<Record<number, AssetId>> = {
  30: "sign-p-127-30",
  40: "sign-p-127-40",
  50: "sign-p-127-50",
  60: "sign-p-127-60",
  80: "sign-p-127-80",
};

export function limitSignUrl(limitKmh: number): string | null {
  const id = LIMIT_SIGN[limitKmh];
  return id === undefined ? null : assetUrl(id);
}

export function penaltyPictoUrl(code: PenaltyCode, limitKmh = 0): string {
  const sign = code === "SPEEDING" ? limitSignUrl(limitKmh) : null;
  return sign ?? assetUrl(PENALTY_ICON[code]);
}

export function bonusPictoUrl(code: BonusCode): string {
  return assetUrl(BONUS_ICON[code]);
}

export function endPictoUrl(status: EndStatus): string {
  return assetUrl(END_ICON[status]);
}
