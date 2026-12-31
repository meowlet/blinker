import type { Hud as HudValues } from "@/game/hud";
import { BONUS_SECONDS, PENALTY_SECONDS } from "@/game/sim/tuning";

import { clockText } from "./format";
import { KeysLegend } from "./keys-legend";
import { BONUS_TEXT, PENALTY_TEXT } from "./penalty-text";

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
  bonusCount: 0,
  lastBonus: null,
  signal: "off",
};

export function Hud({
  hud,
  paused,
  inert,
}: {
  hud: HudValues;
  paused: boolean;
  inert: boolean;
}) {
  return (
    <div className="hud" data-paused={paused} inert={inert}>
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
        {hud.lastBonus === null ? null : (
          <span
            key={`bonus-${hud.bonusCount}`}
            className="hud-flash-text"
            data-bonus
          >
            {BONUS_TEXT[hud.lastBonus]} −{BONUS_SECONDS[hud.lastBonus]} giây
          </span>
        )}
        {hud.lastPenalty === null ? null : (
          <span key={`penalty-${hud.penaltyCount}`} className="hud-flash-text">
            {PENALTY_TEXT[hud.lastPenalty]} +{PENALTY_SECONDS[hud.lastPenalty]}{" "}
            giây
          </span>
        )}
      </output>

      <KeysLegend />
    </div>
  );
}
