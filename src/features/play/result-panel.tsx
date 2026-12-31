"use client";

import { useRef, type KeyboardEvent, type MouseEvent } from "react";

import type { RunEnd } from "@/game/create-game";

import { bonusLines, penaltyLines, secondsText } from "./format";
import { END_TEXT } from "./penalty-text";

const MAX_STARS = 3;

function focus(node: HTMLButtonElement | null): void {
  node?.focus();
}

function activates(event: KeyboardEvent): boolean {
  return event.code === "Space" || event.code === "Enter";
}

export function ResultPanel({
  end,
  onAgain,
}: {
  end: RunEnd;
  onAgain: () => void;
}) {
  const armed = useRef(false);
  const { result } = end;
  if (result.status === "running") return null;

  function arm(event: KeyboardEvent): void {
    if (!activates(event)) return;
    event.stopPropagation();
    if (!event.repeat) armed.current = true;
  }

  function again(event: MouseEvent): void {
    if (event.detail === 0 && !armed.current) return;
    armed.current = false;
    onAgain();
  }

  return (
    <dialog
      open
      className="result-backdrop"
      aria-modal="true"
      aria-labelledby="result-status"
      data-status={result.status}
    >
      <div className="result">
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
            <dd data-testid="result-time" data-ms={result.timeMs}>
              {secondsText(result.timeMs)}
            </dd>
          </div>
          {penaltyLines(end.penalties).map(({ label, ms }) => (
            <div key={label} className="result-line">
              <dt>{label}</dt>
              <dd data-testid="result-penalty">+{secondsText(ms)}</dd>
            </div>
          ))}
          {bonusLines(end.bonuses).map(({ label, ms }) => (
            <div key={label} className="result-line" data-bonus>
              <dt>{label}</dt>
              <dd>{secondsText(ms)}</dd>
            </div>
          ))}
          <div className="result-total">
            <dt>Tổng</dt>
            <dd data-testid="result-total">
              {result.status === "delivered"
                ? secondsText(result.totalMs)
                : "Không tính điểm"}
            </dd>
          </div>
        </dl>
        <button
          ref={focus}
          type="button"
          className="result-again"
          onClick={again}
          onKeyDown={arm}
          onBlur={(event) => {
            armed.current = false;
            event.currentTarget.focus();
          }}
        >
          Chơi lại <kbd>R</kbd>
        </button>
      </div>
    </dialog>
  );
}
