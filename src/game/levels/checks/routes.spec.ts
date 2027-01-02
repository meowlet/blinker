import { describe, expect, it } from "vitest";

import { metres } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const spawn = {
  kind: "car" as const,
  tick: 0,
  segmentId: 0,
  lane: 0,
  pos: 0,
  mkmh: 30_000,
};

describe("validateLevel routes", () => {
  it("reports a traffic exit that does not exist at a junction on its way", () => {
    const level = broken((draft) => {
      draft.traffic.push({ ...spawn, exits: [2, 0, 0] });
      draft.traffic.push({ ...spawn, tick: 1, exits: [2, 1] });
      draft.traffic.push({ ...spawn, tick: 2, exits: [4] });
      draft.traffic.push({ ...spawn, tick: 3, exits: [-1] });
    });
    expect(validateLevel(level)).toEqual([
      "traffic 1: exit 1 does not exist where segment 4 ends",
      "traffic 2: exit 4 does not exist where segment 0 ends",
      "traffic 3: exit -1 does not exist where segment 0 ends",
    ]);
  });

  it("reports a start or a goal that is not beside a kerb", () => {
    const start = broken((draft) => {
      draft.start.pos = metres(100);
    });
    expect(validateLevel(start)).toEqual(["start: it is not beside a kerb"]);
    const goal = broken((draft) => {
      draft.goal.to = metres(251);
    });
    expect(validateLevel(goal)).toEqual(["goal: it is not beside a kerb"]);
    const noKerb = broken((draft) => {
      pick(draft.segments, 0).kerb = [];
    });
    expect(validateLevel(noKerb)).toEqual(["start: it is not beside a kerb"]);
  });

  it("reports guide segments that no connector joins", () => {
    const level = broken((draft) => {
      draft.guide = [0, 5, 3];
    });
    expect(validateLevel(level)).toEqual([
      "guide: no connector from segment 0 to segment 5",
      "guide: no connector from segment 5 to segment 3",
    ]);
  });

  it("reports a goal that only a no-entry road or an illegal turn reaches", () => {
    const message = "the goal cannot be reached legally from the start";
    const noEntry = broken((draft) => {
      pick(draft.segments, 4).noEntry = true;
    });
    expect(validateLevel(noEntry)).toEqual([message]);
    const illegal = broken((draft) => {
      for (const connector of pick(draft.junctions, 0).connectors)
        if (connector.to === 4) connector.legal = false;
    });
    expect(validateLevel(illegal)).toEqual([message]);
    const detour = broken((draft) => {
      for (const connector of pick(draft.junctions, 0).connectors)
        if (connector.from === 0 && connector.to === 4) connector.legal = false;
    });
    expect(validateLevel(detour)).toEqual([]);
  });
});
