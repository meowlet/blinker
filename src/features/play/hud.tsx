import type { SoundStatus } from "@/game/audio/cues";
import type { Hud as HudValues } from "@/game/hud";

import { DriveCluster } from "./drive-cluster";
import { clockText } from "./format";
import { KeysLegend } from "./keys-legend";
import { Notices } from "./notices";
import { SoundToggle } from "./sound-toggle";

export const IDLE_HUD: HudValues = {
  kmh: 0,
  limitKmh: 0,
  seconds: 0,
  penaltySeconds: 0,
  penaltyCount: 0,
  lastPenalty: null,
  bonusSeconds: 0,
  bonusCount: 0,
  lastBonus: null,
  signal: "off",
  signalLit: false,
  turn: null,
  laneBusy: { left: false, right: false },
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
              −{hud.bonusSeconds}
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
  sound,
  muted,
  onMuted,
}: {
  hud: HudValues;
  paused: boolean;
  inert: boolean;
  sound: SoundStatus;
  muted: boolean;
  onMuted: (muted: boolean) => void;
}) {
  return (
    <div className="hud" data-paused={paused} inert={inert}>
      <RunRecord hud={hud} />
      <Notices hud={hud} />
      <DriveCluster hud={hud} />
      <div className="hud-corner">
        <SoundToggle status={sound} muted={muted} onMuted={onMuted} />
        <KeysLegend />
      </div>
    </div>
  );
}
