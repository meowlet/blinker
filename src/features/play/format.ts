import type { Press, TurnHint, TurnKind } from "@/game/next-turn";
import {
  BONUS_SECONDS,
  PENALTY_SECONDS,
  type BonusCode,
  type PenaltyCode,
} from "@/game/sim/tuning";

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const MS_PER_TENTH = 100;

export type ResultLine<Code extends string> = {
  code: Code;
  count: number;
  ms: number;
};

export function clockText(seconds: number): string {
  const rest = seconds % SECONDS_PER_MINUTE;
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest < 10 ? "0" : ""}${rest}`;
}

export function tenthsText(ms: number): string {
  const tenths = Math.round(Math.abs(ms) / MS_PER_TENTH);
  return `${ms < 0 ? "−" : ""}${Math.floor(tenths / 10)},${tenths % 10}`;
}

export function secondsText(ms: number): string {
  return `${tenthsText(ms)} giây`;
}

function grouped<Code extends string>(
  codes: readonly Code[],
  seconds: Record<Code, number>,
  sign: 1 | -1,
): ResultLine<Code>[] {
  const counts = new Map<Code, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts]
    .map(([code, count]) => ({
      code,
      count,
      ms: sign * count * seconds[code] * MS_PER_SECOND,
    }))
    .toSorted((a, b) => Math.abs(b.ms) - Math.abs(a.ms));
}

export function penaltyLines(
  codes: readonly PenaltyCode[],
): ResultLine<PenaltyCode>[] {
  return grouped(codes, PENALTY_SECONDS, 1);
}

export function bonusLines(
  codes: readonly BonusCode[],
): ResultLine<BonusCode>[] {
  return grouped(codes, BONUS_SECONDS, -1);
}

const TURN_TEXT: Record<TurnKind, string> = {
  left: "Rẽ trái",
  right: "Rẽ phải",
  uturn: "Quay đầu",
  roundabout: "Vòng xuyến",
  straight: "Đi thẳng",
};

const PRESS_TEXT: Record<Press, string> = {
  left: "bấm mũi tên trái để chọn lối ra này",
  right: "bấm mũi tên phải để chọn lối ra này",
  either: "bấm mũi tên trái hoặc phải để chọn lối ra này",
};

export function turnText(hint: TurnHint): string {
  const parts = [hint.rejoin ? "Về tuyến" : "", TURN_TEXT[hint.turn]];
  if (hint.ordinal !== null) parts.push(`lối thứ ${hint.ordinal} từ trái sang`);
  if (hint.exit !== null) parts.push(`lối ra thứ ${hint.exit}`);
  parts.push(hint.metres === 0 ? "ngay" : `sau ${hint.metres} m`);
  if (hint.press !== null) parts.push(PRESS_TEXT[hint.press]);
  const [first = "", ...rest] = parts.filter((part) => part !== "");
  return [first, ...rest.map((part) => part.toLowerCase())].join(", ");
}
