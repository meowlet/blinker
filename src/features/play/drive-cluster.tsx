import type { Hud as HudValues } from "@/game/hud";

import { assetUrl, limitSignUrl } from "./pictograms";
import { Picto } from "./picto";
import { TurnHint } from "./turn-hint";

const SIGNAL_TEXT: Record<HudValues["signal"], string> = {
  off: "Xi nhan tắt",
  left: "Xi nhan trái",
  right: "Xi nhan phải",
};

const LAMP_OFF = {
  left: assetUrl("icon-signal-left"),
  right: assetUrl("icon-signal-right"),
};

const LAMP_ON = {
  left: assetUrl("icon-signal-left-on"),
  right: assetUrl("icon-signal-right-on"),
};

function Lamp({
  side,
  on,
  lit,
}: {
  side: "left" | "right";
  on: boolean;
  lit: boolean;
}) {
  return (
    <span className="hud-lamp" data-on={on} data-lit={on && lit} aria-hidden>
      <Picto src={LAMP_OFF[side]} alt="" />
      <span className="hud-lamp-lit">
        <Picto src={LAMP_ON[side]} alt="" />
      </span>
    </span>
  );
}

function Limit({ kmh, limitKmh }: { kmh: number; limitKmh: number }) {
  const sign = limitSignUrl(limitKmh);
  const over = kmh > limitKmh;
  return (
    <span className="hud-limit" data-over={over}>
      {sign === null ? (
        <span className="hud-limit-plain num">
          <span className="visually-hidden">Giới hạn </span>
          {limitKmh}
        </span>
      ) : (
        <Picto src={sign} alt={`Giới hạn ${limitKmh}`} />
      )}
      {over ? (
        <span className="hud-over">
          Quá <span className="num">{kmh - limitKmh}</span>
        </span>
      ) : null}
    </span>
  );
}

export function DriveCluster({ hud }: { hud: HudValues }) {
  const over = hud.limitKmh > 0 && hud.kmh > hud.limitKmh;
  return (
    <div className="hud-drive">
      {hud.turn === null ? null : <TurnHint hint={hud.turn} />}
      <Lamp side="left" on={hud.signal === "left"} lit={hud.signalLit} />
      <span className="plate plate-yellow hud-speed" data-over={over}>
        <span className="num" data-testid="hud-speed">
          {hud.kmh}
        </span>
        <span className="hud-unit">km/h</span>
      </span>
      <Lamp side="right" on={hud.signal === "right"} lit={hud.signalLit} />
      <span className="visually-hidden">{SIGNAL_TEXT[hud.signal]}</span>
      {hud.limitKmh > 0 ? (
        <Limit kmh={hud.kmh} limitKmh={hud.limitKmh} />
      ) : null}
    </div>
  );
}
