import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { roundabout } from "@/game/levels/src/fixtures";

import { segmentOf } from "./level";
import { codesOf, coming, enter, type NpcSeed } from "./testing";
import { SIGNAL_AHEAD_M } from "./tuning";
import { kmh, metres } from "./units";

const ring = buildLevel(roundabout());
const ENTRY = 0;
const LAST_ARC = 11;
const ARC_BEFORE = 10;
const STAYS = 0;
const LEAVES = 1;

function entering(npc: NpcSeed) {
  return codesOf(enter({ on: ring, from: ENTRY, exit: 0, npcs: [npc] }));
}

describe("a car that enters a roundabout in front of a vehicle in the outer lane", () => {
  it("is not fined when that vehicle is inside the indicator distance and leaves at this exit", () => {
    const leaving = coming(ring, LAST_ARC, 60, 10, {
      lane: 1,
      exits: [LEAVES],
    });
    expect(segmentOf(ring, LAST_ARC).length - leaving.pos).toBeLessThan(
      metres(SIGNAL_AHEAD_M),
    );
    expect(entering(leaving)).toEqual([]);
  });

  it("gets NO_YIELD when the same vehicle stays on the ring", () => {
    const staying = coming(ring, LAST_ARC, 60, 10, { lane: 1, exits: [STAYS] });
    expect(entering(staying)).toEqual(["NO_YIELD"]);
  });

  it("gets NO_YIELD when a vehicle that will leave is still beyond the indicator distance", () => {
    const far = coming(ring, ARC_BEFORE, 3, 80, {
      lane: 1,
      exits: [STAYS, LEAVES],
    });
    const between = ring.junctions[
      segmentOf(ring, ARC_BEFORE).to
    ]?.connectors.find(
      (link) => link.from === ARC_BEFORE && link.to === LAST_ARC,
    );
    const toLine =
      segmentOf(ring, ARC_BEFORE).length -
      far.pos +
      (between?.length ?? 0) +
      segmentOf(ring, LAST_ARC).length;
    expect(toLine).toBeGreaterThan(metres(SIGNAL_AHEAD_M));
    expect(toLine).toBeLessThan(kmh(80) * 120);
    expect(entering(far)).toEqual(["NO_YIELD"]);
  });

  it("gets NO_YIELD for a vehicle in the inner lane, which has no way out here", () => {
    const inner = coming(ring, LAST_ARC, 60, 10, { lane: 0, exits: [STAYS] });
    expect(entering(inner)).toEqual(["NO_YIELD"]);
  });
});
