import type { Hud as HudValues } from "@/game/hud";
import { BONUS_SECONDS } from "@/game/sim/tuning";

import { DriveCluster } from "./drive-cluster";
import { clockText } from "./format";
import { KeysLegend } from "./keys-legend";
import { Notices } from "./notices";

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

function RunRecord({ hud }: { hud: HudValues }) {
  const charged = hud.penaltySeconds > 0;
  return (
    <dl className="plate hud-record">
      <div>
        <dt>Thời gian</dt>
        <dd>
          <span className="num" data-testid="hud-time">
            {clockText(hud.seconds)}
          </span>
        </dd>
      </div>
      <div>
        <dt>Phạt</dt>
        <dd>
          <span
            key={hud.penaltyCount}
            className="num hud-chip"
            data-tone={charged ? "charge" : "none"}
          >
            {charged ? <span aria-hidden>+</span> : null}
            <span data-testid="hud-penalty">{hud.penaltySeconds}</span>
          </span>
          <span className="hud-unit">giây</span>
        </dd>
      </div>
      {hud.lastBonus === null ? null : (
        <div>
          <dt>Thưởng</dt>
          <dd>
            <span
              key={hud.bonusCount}
              className="num hud-chip"
              data-tone="credit"
            >
              −{hud.bonusCount * BONUS_SECONDS[hud.lastBonus]}
            </span>
            <span className="hud-unit">giây</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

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
      <RunRecord hud={hud} />
      <Notices hud={hud} />
      <DriveCluster hud={hud} />
      <KeysLegend />
    </div>
  );
}
