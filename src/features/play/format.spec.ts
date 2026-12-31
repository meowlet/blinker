import { describe, expect, it } from "vitest";

import { BONUS_SECONDS, PENALTY_SECONDS } from "@/game/sim/tuning";

import { bonusLines, clockText, penaltyLines, secondsText } from "./format";
import { BONUS_TEXT, PENALTY_TEXT } from "./penalty-text";

describe("clockText", () => {
  it("pads the seconds and counts the minutes", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(9)).toBe("0:09");
    expect(clockText(59)).toBe("0:59");
    expect(clockText(60)).toBe("1:00");
    expect(clockText(754)).toBe("12:34");
  });
});

describe("secondsText", () => {
  it("writes tenths of a second with a decimal comma", () => {
    expect(secondsText(0)).toBe("0,0 giây");
    expect(secondsText(6000)).toBe("6,0 giây");
    expect(secondsText(16483)).toBe("16,5 giây");
    expect(secondsText(271_600)).toBe("271,6 giây");
  });

  it("carries a rounded tenth into the seconds", () => {
    expect(secondsText(9960)).toBe("10,0 giây");
  });

  it("marks time taken off with a minus sign", () => {
    expect(secondsText(-2000)).toBe("−2,0 giây");
  });
});

describe("penaltyLines", () => {
  it("is empty for a clean run", () => {
    expect(penaltyLines([])).toEqual([]);
  });

  it("counts a repeated penalty on one line, in order of first offence", () => {
    expect(penaltyLines(["NO_SIGNAL", "SPEEDING", "NO_SIGNAL"])).toEqual([
      {
        label: `${PENALTY_TEXT.NO_SIGNAL} ×2`,
        ms: 2 * PENALTY_SECONDS.NO_SIGNAL * 1000,
      },
      { label: PENALTY_TEXT.SPEEDING, ms: PENALTY_SECONDS.SPEEDING * 1000 },
    ]);
  });
});

describe("bonusLines", () => {
  it("takes the seconds of each bonus off", () => {
    expect(bonusLines(["ROUNDABOUT_SIGNAL", "ROUNDABOUT_SIGNAL"])).toEqual([
      {
        label: `${BONUS_TEXT.ROUNDABOUT_SIGNAL} ×2`,
        ms: -2 * BONUS_SECONDS.ROUNDABOUT_SIGNAL * 1000,
      },
    ]);
  });
});
