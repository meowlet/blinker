import { describe, expect, it } from "vitest";

import { blinkGlow } from "@/game/render/vehicle-look";

import { BLINK_TICKS, blinkPhase, lampLit } from "./signal-blink";

describe("lampLit", () => {
  it("is off whenever the signal is off", () => {
    for (let ticks = 0; ticks < BLINK_TICKS * 2; ticks++)
      expect(lampLit({ signal: "off", signalTicks: ticks })).toBe(false);
  });

  it("is lit for the first half of each blink and dark for the second", () => {
    expect(lampLit({ signal: "left", signalTicks: 0 })).toBe(true);
    expect(lampLit({ signal: "left", signalTicks: BLINK_TICKS - 1 })).toBe(
      true,
    );
    expect(lampLit({ signal: "right", signalTicks: BLINK_TICKS })).toBe(false);
    expect(lampLit({ signal: "right", signalTicks: BLINK_TICKS * 2 - 1 })).toBe(
      false,
    );
    expect(lampLit({ signal: "right", signalTicks: BLINK_TICKS * 2 })).toBe(
      true,
    );
  });

  it("is dark exactly when the lamps drawn on the car are dark", () => {
    for (let ticks = 0; ticks < BLINK_TICKS * 6; ticks++)
      expect(lampLit({ signal: "left", signalTicks: ticks })).toBe(
        blinkGlow(ticks, true) > 0,
      );
  });
});

describe("blinkPhase", () => {
  it("wraps every two halves and never goes negative", () => {
    expect(blinkPhase(BLINK_TICKS * 2 + 5)).toBe(5);
    expect(blinkPhase(-3)).toBe(0);
  });
});
