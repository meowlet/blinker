"use client";

import { useState, type MouseEvent } from "react";

import { assetUrl } from "./pictograms";
import { Picto } from "./picto";

const ARROWS: Partial<Record<string, string>> = {
  "←": assetUrl("icon-key-left"),
  "→": assetUrl("icon-key-right"),
};

const KEYS: [string[], string][] = [
  [["W"], "ga"],
  [["S"], "phanh"],
  [["Space"], "phanh gấp"],
  [["Q", "E"], "xi nhan trái, phải"],
  [["A", "D"], "sang làn trái, phải"],
  [["←", "→"], "chọn lối ra"],
  [["R"], "chơi lại"],
  [["Esc"], "tạm dừng"],
];

function Key({ name }: { name: string }) {
  const arrow = ARROWS[name];
  return (
    <kbd>{arrow === undefined ? name : <Picto src={arrow} alt={name} />}</kbd>
  );
}

export function KeysLegend() {
  const [open, setOpen] = useState(true);

  function toggle(event: MouseEvent<HTMLButtonElement>): void {
    setOpen(!open);
    event.currentTarget.blur();
  }

  return (
    <div className="plate plate-dark hud-keys">
      <button
        type="button"
        className="hud-keys-toggle"
        tabIndex={-1}
        aria-expanded={open}
        aria-controls="hud-keys-list"
        onClick={toggle}
      >
        <Picto src={assetUrl("icon-chevron")} alt="" />
        Phím
      </button>
      <ul id="hud-keys-list" aria-label="Phím điều khiển" hidden={!open}>
        {KEYS.map(([keys, action]) => (
          <li key={action}>
            <span className="hud-keys-caps">
              {keys.map((name) => (
                <Key key={name} name={name} />
              ))}
            </span>
            <span>{action}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
