"use client";

import type { KeyboardEvent } from "react";

import type { RunEnd } from "@/game/create-game";
import { BONUS_SECONDS, PENALTY_SECONDS } from "@/game/sim/tuning";

import { keepFromGame } from "./keys-legend";
import {
  BONUS_TEXT,
  END_TEXT,
  PENALTY_TEXT,
  secondsText,
} from "./penalty-text";

const MS_PER_SECOND = 1000;
const MAX_STARS = 3;

type Line = { label: string; ms: number };

function grouped<Code extends string>(
  codes: readonly Code[],
  text: Record<Code, string>,
  seconds: Record<Code, number>,
  sign: 1 | -1,
): Line[] {
  const counts = new Map<Code, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts].map(([code, count]) => ({
    label: count > 1 ? `${text[code]} ×${count}` : text[code],
    ms: sign * count * seconds[code] * MS_PER_SECOND,
  }));
}

function focus(node: HTMLButtonElement | null): void {
  node?.focus();
}

function holdFocus(event: KeyboardEvent): void {
  if (event.code === "Tab") event.preventDefault();
}

export function ResultPanel({
  end,
  onAgain,
}: {
  end: RunEnd;
  onAgain: () => void;
}) {
  const { result } = end;
  if (result.status === "running") return null;
  const lines = [
    ...grouped(end.penalties, PENALTY_TEXT, PENALTY_SECONDS, 1),
    ...grouped(end.bonuses, BONUS_TEXT, BONUS_SECONDS, -1),
  ];

  return (
    <div className="result-backdrop">
      <dialog
        open
        className="result"
        aria-modal="true"
        aria-labelledby="result-status"
        data-status={result.status}
        onKeyDown={holdFocus}
      >
        <h2 id="result-status" data-testid="result-status">
          {END_TEXT[result.status]}
        </h2>
        <p className="result-stars">
          <span className="visually-hidden">
            {result.stars} trên {MAX_STARS} sao
          </span>
          <span aria-hidden>{"★".repeat(result.stars)}</span>
          <span className="result-stars-empty" aria-hidden>
            {"★".repeat(MAX_STARS - result.stars)}
          </span>
        </p>
        <dl className="result-lines">
          <div>
            <dt>Thời gian</dt>
            <dd>{secondsText(result.timeMs)}</dd>
          </div>
          {lines.map(({ label, ms }) => (
            <div key={label} className="result-line" data-bonus={ms < 0}>
              <dt>{label}</dt>
              <dd>
                {ms < 0 ? "" : "+"}
                {secondsText(ms)}
              </dd>
            </div>
          ))}
          <div className="result-total">
            <dt>Tổng</dt>
            <dd data-testid="result-total">{secondsText(result.totalMs)}</dd>
          </div>
        </dl>
        <button
          ref={focus}
          type="button"
          className="result-again"
          onClick={onAgain}
          onKeyDown={keepFromGame}
        >
          Chơi lại <kbd>R</kbd>
        </button>
      </dialog>
    </div>
  );
}
