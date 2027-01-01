import { describe, expect, it } from "vitest";

import type { TurnHint } from "@/game/next-turn";
import { BONUS_SECONDS, PENALTY_SECONDS } from "@/game/sim/tuning";

import {
  bonusLines,
  clockText,
  penaltyLines,
  secondsText,
  tenthsText,
  turnText,
} from "./format";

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

describe("tenthsText", () => {
  it("writes the figure with no unit", () => {
    expect(tenthsText(3000)).toBe("3,0");
    expect(tenthsText(-2000)).toBe("−2,0");
  });
});

describe("penaltyLines", () => {
  it("is empty for a clean run", () => {
    expect(penaltyLines([])).toEqual([]);
  });

  it("counts a repeated penalty on one line", () => {
    expect(penaltyLines(["NO_SIGNAL", "NO_SIGNAL"])).toEqual([
      { code: "NO_SIGNAL", count: 2, ms: 2 * PENALTY_SECONDS.NO_SIGNAL * 1000 },
    ]);
  });

  it("puts the costliest line first and keeps ties in order of first offence", () => {
    expect(
      penaltyLines([
        "WRONG_LANE",
        "NO_SIGNAL",
        "RED_LIGHT",
        "SPEEDING",
        "NO_SIGNAL",
        "NO_SIGNAL",
      ]).map(({ code }) => code),
    ).toEqual(["RED_LIGHT", "NO_SIGNAL", "SPEEDING", "WRONG_LANE"]);
  });
});

describe("bonusLines", () => {
  it("takes the seconds of each bonus off", () => {
    expect(bonusLines(["ROUNDABOUT_SIGNAL", "ROUNDABOUT_SIGNAL"])).toEqual([
      {
        code: "ROUNDABOUT_SIGNAL",
        count: 2,
        ms: -2 * BONUS_SECONDS.ROUNDABOUT_SIGNAL * 1000,
      },
    ]);
  });
});

describe("turnText", () => {
  const hint = (more: Partial<TurnHint>): TurnHint => ({
    turn: "left",
    exit: null,
    ordinal: null,
    metres: 120,
    onRoute: true,
    press: null,
    rejoin: false,
    ...more,
  });

  it("says the turn and how far it is, in steps the plate shows", () => {
    expect(turnText(hint({}))).toBe("Rẽ trái, sau 120 m");
    expect(turnText(hint({ turn: "right", metres: 0 }))).toBe("Rẽ phải, ngay");
    expect(turnText(hint({ turn: "uturn", metres: 20 }))).toBe(
      "Quay đầu, sau 20 m",
    );
  });

  it("names the exit to take at a roundabout", () => {
    expect(turnText(hint({ turn: "roundabout", exit: 3, metres: 140 }))).toBe(
      "Vòng xuyến, lối ra thứ 3, sau 140 m",
    );
    expect(turnText(hint({ turn: "roundabout", exit: 1, metres: 0 }))).toBe(
      "Vòng xuyến, lối ra thứ 1, ngay",
    );
  });

  it("tells two exits of one kind apart and says which key picks the right one", () => {
    expect(turnText(hint({ ordinal: 2, metres: 50 }))).toBe(
      "Rẽ trái, lối thứ 2 từ trái sang, sau 50 m",
    );
    expect(turnText(hint({ metres: 50, onRoute: false, press: "right" }))).toBe(
      "Rẽ trái, sau 50 m, bấm mũi tên phải để chọn lối ra này",
    );
    expect(
      turnText(hint({ turn: "straight", metres: 30, press: "either" })),
    ).toBe("Đi thẳng, sau 30 m, bấm mũi tên trái hoặc phải để chọn lối ra này");
  });

  it("says when the turn leads back to the route", () => {
    expect(turnText(hint({ turn: "uturn", metres: 300, rejoin: true }))).toBe(
      "Về tuyến, quay đầu, sau 300 m",
    );
  });
});
