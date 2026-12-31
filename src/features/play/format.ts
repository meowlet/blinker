import {
  BONUS_SECONDS,
  PENALTY_SECONDS,
  type BonusCode,
  type PenaltyCode,
} from "@/game/sim/tuning";

import { BONUS_TEXT, PENALTY_TEXT } from "./penalty-text";

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const MS_PER_TENTH = 100;

export type ResultLine = { label: string; ms: number };

export function clockText(seconds: number): string {
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest < 10 ? "0" : ""}${rest}`;
}

export function secondsText(ms: number): string {
  const tenths = Math.round(Math.abs(ms) / MS_PER_TENTH);
  return `${ms < 0 ? "−" : ""}${Math.floor(tenths / 10)},${tenths % 10} giây`;
}

function grouped<Code extends string>(
  codes: readonly Code[],
  text: Record<Code, string>,
  seconds: Record<Code, number>,
  sign: 1 | -1,
): ResultLine[] {
  const counts = new Map<Code, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts].map(([code, count]) => ({
    label: count > 1 ? `${text[code]} ×${count}` : text[code],
    ms: sign * count * seconds[code] * MS_PER_SECOND,
  }));
}

export function penaltyLines(codes: readonly PenaltyCode[]): ResultLine[] {
  return grouped(codes, PENALTY_TEXT, PENALTY_SECONDS, 1);
}

export function bonusLines(codes: readonly BonusCode[]): ResultLine[] {
  return grouped(codes, BONUS_TEXT, BONUS_SECONDS, -1);
}
