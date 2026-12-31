"use client";

import { useEffect, useState } from "react";

import type { Hud as HudValues } from "@/game/hud";
import { PENALTY_SECONDS, type PenaltyCode } from "@/game/sim/tuning";

import { KeysLegend } from "./keys-legend";
import { clockText, PENALTY_TEXT } from "./penalty-text";

const FLASH_MS = 3000;

const SIGNAL_TEXT: Record<HudValues["signal"], string> = {
  off: "Xi nhan tắt",
  left: "Xi nhan trái",
  right: "Xi nhan phải",
};

export const IDLE_HUD: HudValues = {
  kmh: 0,
  limitKmh: 0,
  seconds: 0,
  penaltySeconds: 0,
  penaltyCount: 0,
  lastPenalty: null,
  signal: "off",
};

function PenaltyFlash({ code }: { code: PenaltyCode }) {
  const [shown, setShown] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setShown(false), FLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  return shown ? (
    <span className="hud-flash-text">
      {PENALTY_TEXT[code]} +{PENALTY_SECONDS[code]} giây
    </span>
  ) : null;
}

export function Hud({ hud }: { hud: HudValues }) {
  return (
    <div className="hud">
      <div className="hud-panel hud-drive">
        <span
          className="hud-signal"
          data-on={hud.signal === "left"}
          aria-hidden
        >
          ◀
        </span>
        <span className="hud-speed">
          <span className="hud-number" data-testid="hud-speed">
            {hud.kmh}
          </span>
          <span className="hud-unit">km/h</span>
        </span>
        <span
          className="hud-signal"
          data-on={hud.signal === "right"}
          aria-hidden
        >
          ▶
        </span>
        <span className="visually-hidden">{SIGNAL_TEXT[hud.signal]}</span>
        {hud.limitKmh > 0 ? (
          <span className="hud-limit" data-over={hud.kmh > hud.limitKmh}>
            <span className="visually-hidden">Giới hạn </span>
            {hud.limitKmh}
          </span>
        ) : null}
      </div>

      <dl className="hud-panel hud-score">
        <div>
          <dt>Thời gian</dt>
          <dd className="hud-number" data-testid="hud-time">
            {clockText(hud.seconds)}
          </dd>
        </div>
        <div>
          <dt>Phạt</dt>
          <dd className="hud-penalty" data-on={hud.penaltySeconds > 0}>
            +
            <span className="hud-number" data-testid="hud-penalty">
              {hud.penaltySeconds}
            </span>
            <span className="hud-unit"> giây</span>
          </dd>
        </div>
      </dl>

      <output className="hud-flash">
        {hud.lastPenalty === null ? null : (
          <PenaltyFlash key={hud.penaltyCount} code={hud.lastPenalty} />
        )}
      </output>

      <KeysLegend />
    </div>
  );
}
