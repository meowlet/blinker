"use client";

import { useState, type KeyboardEvent, type MouseEvent } from "react";

const KEYS: [string, string][] = [
  ["W", "ga"],
  ["S", "phanh"],
  ["Space", "phanh gấp"],
  ["Q E", "xi nhan trái, phải"],
  ["A D", "sang làn trái, phải"],
  ["← →", "chọn lối ra"],
  ["R", "chơi lại"],
  ["Esc", "tạm dừng"],
];

export function keepFromGame(event: KeyboardEvent): void {
  if (event.code === "Space" || event.code === "Enter") event.stopPropagation();
}

export function KeysLegend() {
  const [open, setOpen] = useState(true);

  function toggle(event: MouseEvent<HTMLButtonElement>): void {
    setOpen(!open);
    if (event.detail > 0) event.currentTarget.blur();
  }

  return (
    <div className="hud-panel hud-keys">
      <button
        type="button"
        className="hud-keys-toggle"
        aria-expanded={open}
        aria-controls="hud-keys-list"
        onClick={toggle}
        onKeyDown={keepFromGame}
      >
        Phím {open ? "▾" : "▸"}
      </button>
      <ul id="hud-keys-list" aria-label="Phím điều khiển" hidden={!open}>
        {KEYS.map(([key, action]) => (
          <li key={key}>
            <kbd>{key}</kbd> {action}
          </li>
        ))}
      </ul>
    </div>
  );
}
