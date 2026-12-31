"use client";

import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import type { RunEnd } from "@/game/create-game";

import { tenthsText } from "./format";
import { END_REASON, END_TEXT, STAR_TEXT } from "./penalty-text";
import { assetUrl, endPictoUrl } from "./pictograms";
import { ResultLines } from "./result-lines";
import { Picto } from "./picto";

const SCROLL_STEP_PX = 56;
const SCROLL_SLACK_PX = 4;

const SCROLL_KEYS: Partial<Record<string, number>> = {
  ArrowUp: -SCROLL_STEP_PX,
  ArrowDown: SCROLL_STEP_PX,
};

function focus(node: HTMLButtonElement | null): void {
  node?.focus();
}

function activates(event: KeyboardEvent): boolean {
  return event.code === "Space" || event.code === "Enter";
}

function Stars({ stars }: { stars: number }) {
  return (
    <ul className="result-stars" aria-label={`${stars} trên 3 sao`}>
      {STAR_TEXT.map((text, at) => (
        <li key={text} data-met={at < stars}>
          <Picto
            src={assetUrl(at < stars ? "icon-star-full" : "icon-star-empty")}
            alt={at < stars ? "Đạt:" : "Chưa đạt:"}
          />
          {text}
        </li>
      ))}
    </ul>
  );
}

export function ResultPanel({
  end,
  onAgain,
}: {
  end: RunEnd;
  onAgain: () => void;
}) {
  const armed = useRef(false);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState(false);
  const { result } = end;
  if (result.status === "running") return null;

  function measure(): void {
    const node = scroller.current;
    if (!node) return;
    setMore(
      node.scrollHeight - node.scrollTop - node.clientHeight > SCROLL_SLACK_PX,
    );
  }

  function attach(node: HTMLDivElement | null): (() => void) | undefined {
    scroller.current = node;
    if (!node) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }

  function onKey(event: KeyboardEvent): void {
    const step = SCROLL_KEYS[event.code];
    if (step !== undefined) {
      event.preventDefault();
      scroller.current?.scrollBy({ top: step });
      return;
    }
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
      className="plate result"
      aria-modal="true"
      aria-labelledby="result-status"
      data-status={result.status}
    >
      <header className="result-head">
        <Picto src={endPictoUrl(result.status)} alt="" />
        <h2 id="result-status" data-testid="result-status">
          {END_TEXT[result.status]}
        </h2>
      </header>
      <div className="result-body">
        {result.status === "delivered" ? null : (
          <p className="result-reason">{END_REASON[result.status]}</p>
        )}
        <p className="result-total">
          <span className="result-total-label">Tổng</span>
          {result.status === "delivered" ? (
            <span data-testid="result-total">
              <span className="num">{tenthsText(result.totalMs)}</span> giây
            </span>
          ) : (
            <span className="result-total-none" data-testid="result-total">
              Không tính điểm
            </span>
          )}
        </p>
        {result.status === "delivered" ? <Stars stars={result.stars} /> : null}
        <div ref={attach} className="result-scroll" onScroll={measure}>
          <ResultLines end={end} />
          <p className="result-more" hidden={!more}>
            Còn nữa
            <span className="result-more-keys" aria-hidden>
              <kbd>
                <Picto src={assetUrl("icon-key-left")} alt="" />
              </kbd>
              <kbd>
                <Picto src={assetUrl("icon-key-right")} alt="" />
              </kbd>
            </span>
            <span className="visually-hidden">: cuộn bằng phím lên, xuống</span>
          </p>
        </div>
        <button
          ref={focus}
          type="button"
          className="result-again"
          onClick={again}
          onKeyDown={onKey}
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
