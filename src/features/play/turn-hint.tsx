import type { Press, TurnHint as Hint, TurnKind } from "@/game/next-turn";

import { turnText } from "./format";
import { assetUrl } from "./pictograms";
import { Picto } from "./picto";

const ARROW: Record<TurnKind, string> = {
  left: assetUrl("icon-turn-left"),
  right: assetUrl("icon-turn-right"),
  uturn: assetUrl("icon-turn-uturn"),
  roundabout: assetUrl("icon-turn-roundabout"),
  straight: assetUrl("icon-turn-straight"),
};

const KEY = {
  left: assetUrl("icon-key-left"),
  right: assetUrl("icon-key-right"),
};

const KEYS: Record<Press, ("left" | "right")[]> = {
  left: ["left"],
  right: ["right"],
  either: ["left", "right"],
};

function Which({ hint }: { hint: Hint }) {
  const number = hint.exit ?? hint.ordinal;
  if (number === null) return null;
  return (
    <span className="hud-turn-which">
      {hint.exit === null ? "Lối thứ" : "Lối ra"}{" "}
      <span className="num">{number}</span>
    </span>
  );
}

function Note({ hint }: { hint: Hint }) {
  if (!hint.rejoin && hint.press === null) return null;
  return (
    <p className="hud-turn-note" aria-hidden>
      {hint.rejoin ? <span>Về tuyến</span> : null}
      {hint.press === null ? null : (
        <span className="hud-turn-pick">
          Chọn
          {KEYS[hint.press].map((side) => (
            <kbd key={side}>
              <Picto src={KEY[side]} alt="" />
            </kbd>
          ))}
        </span>
      )}
    </p>
  );
}

export function TurnHint({ hint }: { hint: Hint }) {
  return (
    <div
      className="hud-turn"
      data-testid="hud-turn"
      data-turn={hint.turn}
      data-metres={hint.metres}
      data-exit={hint.exit ?? hint.ordinal ?? undefined}
      data-on-route={hint.onRoute}
      data-rejoin={hint.rejoin}
    >
      <span className="visually-hidden">{turnText(hint)}</span>
      <p className="plate plate-blue hud-turn-sign" aria-hidden>
        <Picto src={ARROW[hint.turn]} alt="" />
        <span className="hud-turn-text">
          <Which hint={hint} />
          {hint.metres === 0 ? (
            <span className="hud-turn-now">Ngay</span>
          ) : (
            <span className="hud-turn-far">
              <span className="num">{hint.metres}</span>
              <span className="hud-unit">m</span>
            </span>
          )}
        </span>
      </p>
      <Note hint={hint} />
    </div>
  );
}
