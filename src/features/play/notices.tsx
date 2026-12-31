"use client";

import { useState } from "react";

import type { Hud as HudValues } from "@/game/hud";
import {
  BONUS_SECONDS,
  PENALTY_SECONDS,
  type PenaltyCode,
} from "@/game/sim/tuning";

import {
  BONUS_HINT,
  BONUS_TEXT,
  PENALTY_HINT,
  PENALTY_TEXT,
} from "./penalty-text";
import { bonusPictoUrl, penaltyPictoUrl } from "./pictograms";
import { Picto } from "./picto";

type Charge = { count: number; code: PenaltyCode; limitKmh: number };

type Seen = { count: number; latest: Charge | null; earlier: Charge | null };

const NONE: Seen = { count: 0, latest: null, earlier: null };

function seenAfter(seen: Seen, hud: HudValues): Seen {
  if (hud.lastPenalty === null || hud.penaltyCount < seen.count)
    return { ...NONE, count: hud.penaltyCount };
  return {
    count: hud.penaltyCount,
    latest: {
      count: hud.penaltyCount,
      code: hud.lastPenalty,
      limitKmh: hud.limitKmh,
    },
    earlier: seen.latest,
  };
}

function Notice({
  tone,
  picto,
  name,
  hint,
  cost,
  old = false,
}: {
  tone: "blue" | "green";
  picto: string;
  name: string;
  hint: string;
  cost: string;
  old?: boolean;
}) {
  return (
    <p className={`plate plate-${tone} hud-notice`} data-old={old}>
      <Picto className="hud-notice-picto" src={picto} alt="" />
      <span className="hud-notice-text">
        <strong>{name}</strong>
        <span className="hud-notice-hint">{hint}</span>
      </span>
      <span className="hud-notice-cost">
        <span className="num">{cost}</span>
        <span className="hud-unit">giây</span>
      </span>
    </p>
  );
}

function Charged({ charge, old }: { charge: Charge; old: boolean }) {
  return (
    <Notice
      tone="blue"
      picto={penaltyPictoUrl(charge.code, charge.limitKmh)}
      name={PENALTY_TEXT[charge.code]}
      hint={PENALTY_HINT[charge.code]}
      cost={`+${PENALTY_SECONDS[charge.code]}`}
      old={old}
    />
  );
}

export function Notices({ hud }: { hud: HudValues }) {
  const [seen, setSeen] = useState(NONE);
  if (hud.penaltyCount !== seen.count) setSeen(seenAfter(seen, hud));

  return (
    <output className="hud-notices" aria-label="Thông báo">
      {hud.lastBonus === null ? null : (
        <Notice
          key={`bonus-${hud.bonusCount}`}
          tone="green"
          picto={bonusPictoUrl(hud.lastBonus)}
          name={BONUS_TEXT[hud.lastBonus]}
          hint={BONUS_HINT[hud.lastBonus]}
          cost={`−${BONUS_SECONDS[hud.lastBonus]}`}
        />
      )}
      {seen.earlier === null ? null : (
        <Charged
          key={`penalty-${seen.earlier.count}`}
          charge={seen.earlier}
          old
        />
      )}
      {seen.latest === null ? null : (
        <Charged
          key={`penalty-${seen.latest.count}`}
          charge={seen.latest}
          old={false}
        />
      )}
    </output>
  );
}
