import type { RunEnd } from "@/game/create-game";

import { bonusLines, penaltyLines, tenthsText } from "./format";
import {
  BONUS_HINT,
  BONUS_TEXT,
  PENALTY_HINT,
  PENALTY_TEXT,
} from "./penalty-text";
import { bonusPictoUrl, penaltyPictoUrl } from "./pictograms";
import { Picto } from "./picto";

function Line({
  picto,
  name,
  count,
  hint,
  children,
}: {
  picto: string;
  name: string;
  count: number;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="result-line">
      <Picto className="result-picto" src={picto} alt="" />
      <dt>
        <b>{name}</b>
        {count > 1 ? <span className="num result-times">×{count}</span> : null}
        <small>{hint}</small>
      </dt>
      {children}
    </div>
  );
}

export function ResultLines({ end }: { end: RunEnd }) {
  const delivered = end.result.status === "delivered";
  return (
    <dl className="result-lines">
      <div className="result-line">
        <span />
        <dt>
          <b>{delivered ? "Thời gian" : "Thời gian đã chạy"}</b>
        </dt>
        <dd
          className="num"
          data-testid="result-time"
          data-ms={end.result.timeMs}
        >
          {tenthsText(end.result.timeMs)}
        </dd>
      </div>
      {penaltyLines(end.penalties).map(({ code, count, ms }) => (
        <Line
          key={code}
          picto={penaltyPictoUrl(code)}
          name={PENALTY_TEXT[code]}
          count={count}
          hint={PENALTY_HINT[code]}
        >
          <dd className="num" data-testid="result-penalty">
            +{tenthsText(ms)}
          </dd>
        </Line>
      ))}
      {bonusLines(end.bonuses).map(({ code, count, ms }) => (
        <Line
          key={code}
          picto={bonusPictoUrl(code)}
          name={BONUS_TEXT[code]}
          count={count}
          hint={BONUS_HINT[code]}
        >
          <dd className="num result-credit">{tenthsText(ms)}</dd>
        </Line>
      ))}
      {end.penalties.length === 0 ? (
        <div className="result-line result-clean">
          <dt>Không phạm lỗi nào.</dt>
        </div>
      ) : null}
    </dl>
  );
}
