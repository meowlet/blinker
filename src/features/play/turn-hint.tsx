import type { TurnHint as Hint, TurnKind } from "@/game/next-turn";

import { turnText } from "./format";
import { assetUrl } from "./pictograms";
import { Picto } from "./picto";

const ARROW: Record<TurnKind, string> = {
  left: assetUrl("icon-turn-left"),
  right: assetUrl("icon-turn-right"),
  uturn: assetUrl("icon-turn-uturn"),
  roundabout: assetUrl("icon-turn-roundabout"),
};

export function TurnHint({ hint }: { hint: Hint }) {
  return (
    <p
      className="plate plate-blue hud-turn"
      data-testid="hud-turn"
      data-turn={hint.turn}
      data-metres={hint.metres}
    >
      <Picto src={ARROW[hint.turn]} alt="" />
      <span className="visually-hidden">{turnText(hint)}</span>
      {hint.exit === null ? null : (
        <span className="hud-turn-exit" aria-hidden>
          Lối ra <span className="num">{hint.exit}</span>
        </span>
      )}
      {hint.metres === 0 ? (
        <span className="hud-turn-now" aria-hidden>
          Ngay
        </span>
      ) : (
        <span className="hud-turn-far" aria-hidden>
          <span className="num">{hint.metres}</span>
          <span className="hud-unit">m</span>
        </span>
      )}
    </p>
  );
}
