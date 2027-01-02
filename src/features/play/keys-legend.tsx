"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";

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
  [["M"], "tiếng"],
  [["Esc"], "tạm dừng"],
];

const TOGGLE_CODE = "KeyK";
const SHORT_SCREEN = "(height <= 560px)";

function onShortScreen(changed: () => void): () => void {
  const query = window.matchMedia(SHORT_SCREEN);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

function isShortScreen(): boolean {
  return window.matchMedia(SHORT_SCREEN).matches;
}

function Key({ name }: { name: string }) {
  const arrow = ARROWS[name];
  return (
    <kbd>{arrow === undefined ? name : <Picto src={arrow} alt={name} />}</kbd>
  );
}

export function KeysLegend() {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const short = useSyncExternalStore(onShortScreen, isShortScreen, () => false);
  const open = chosen ?? !short;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.code !== TOGGLE_CODE || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      setChosen((choice) => !(choice ?? !short));
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [short]);

  function toggle(event: MouseEvent<HTMLButtonElement>): void {
    setChosen(!open);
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
        aria-keyshortcuts="K"
        onClick={toggle}
      >
        <Picto src={assetUrl("icon-chevron")} alt="" />
        Phím
        <kbd>K</kbd>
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
