import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Hud } from "@/game/hud";

import { DriveCluster } from "./drive-cluster";
import { IDLE_HUD } from "./hud";

function lamp(markup: string, side: "left" | "right"): string {
  const from = markup.indexOf(`data-testid="hud-lamp-${side}"`);
  const end = markup.indexOf('data-testid="hud-', from + 1);
  return markup.slice(from, end === -1 ? undefined : end);
}

function drawn(more: Partial<Hud>): string {
  return renderToStaticMarkup(
    createElement(DriveCluster, { hud: { ...IDLE_HUD, ...more } }),
  );
}

describe("the lane lamps beside the speed", () => {
  it("draw the plain arrows while both lanes are clear", () => {
    const markup = drawn({});
    expect(markup).not.toContain("blocked.svg");
    expect(lamp(markup, "left")).toContain('data-busy="false"');
    expect(lamp(markup, "right")).toContain('data-busy="false"');
  });

  it.each([
    ["left", "right", "Làn bên trái có xe, chưa sang được"],
    ["right", "left", "Làn bên phải có xe, chưa sang được"],
  ] as const)(
    "draw the barred arrow with its words on the %s only",
    (side, other, words) => {
      const markup = drawn({
        laneBusy: { left: side === "left", right: side === "right" },
      });
      const busy = lamp(markup, side);
      expect(busy).toContain('data-busy="true"');
      expect(busy).toContain(`signal-${side}-blocked.svg`);
      expect(busy).toContain(`alt="${words}"`);
      expect(lamp(markup, other)).toContain('data-busy="false"');
      expect(lamp(markup, other)).not.toContain("blocked.svg");
    },
  );

  it("keeps the barred arrow while that side's indicator blinks", () => {
    const markup = drawn({
      signal: "right",
      signalLit: true,
      laneBusy: { left: false, right: true },
    });
    const right = lamp(markup, "right");
    expect(right).toContain('data-lit="true"');
    expect(right).toContain("signal-right-blocked.svg");
    expect(right.indexOf("signal-right-on.svg")).toBeLessThan(
      right.indexOf("signal-right-blocked.svg"),
    );
  });
});
