import { describe, expect, it } from "vitest";

import { loadLevel } from "@/game/levels/index";
import type { Connector, Junction, Turn } from "@/game/sim/level";
import { segmentOf } from "@/game/sim/level";
import { POS_PER_METRE } from "@/game/sim/units";

import { npcSignal, SIGNAL_AHEAD_M } from "./npc-signal";

const town = loadLevel("test-town");

function find(turn: Turn, roundabout = false, needsStraight = false) {
  for (const junction of town.junctions) {
    if (junction.roundabout !== roundabout) continue;
    const connector = junction.connectors.find(
      (c) =>
        c.turn === turn &&
        (roundabout ||
          segmentOf(town, c.from).length >
            (SIGNAL_AHEAD_M + 20) * POS_PER_METRE) &&
        (!needsStraight ||
          junction.connectors.some(
            (other) =>
              other.from === c.from &&
              other.fromLane === c.fromLane &&
              other.turn === "straight",
          )),
    );
    if (connector) return { junction, connector };
  }
  throw new Error(`no ${turn} connector`);
}

function routed({
  junction,
  connector,
}: {
  junction: Junction;
  connector: Connector;
}) {
  const exits = junction.exits.find((entry) => entry.from === connector.from);
  const exit = exits ? exits.to.indexOf(connector.to) : -1;
  if (exit < 0) throw new Error("no exit");
  const level = {
    ...town,
    traffic: [
      {
        kind: "car" as const,
        tick: 0,
        segmentId: connector.from,
        lane: connector.fromLane,
        pos: 0,
        mkmh: 30_000,
        exits: [exit],
      },
    ],
  };
  const before = (metres: number) => ({
    spawn: 0,
    exitIndex: 0,
    place: {
      kind: "segment" as const,
      id: connector.from,
      lane: connector.fromLane,
      pos: segmentOf(town, connector.from).length - metres * POS_PER_METRE,
    },
  });
  const inside = {
    spawn: 0,
    exitIndex: 1,
    place: {
      kind: "connector" as const,
      id: connector.id,
      junctionId: junction.id,
      pos: Math.floor(connector.length / 2),
    },
  };
  return { level, before, inside };
}

describe("npcSignal", () => {
  it.each([
    ["left", "left"],
    ["right", "right"],
    ["uturn", "left"],
    ["straight", "off"],
  ] as const)("shows a %s turn as %s", (turn, side) => {
    const { level, before, inside } = routed(find(turn));
    expect(npcSignal(level, before(SIGNAL_AHEAD_M - 1))).toBe(side);
    expect(npcSignal(level, before(1))).toBe(side);
    expect(npcSignal(level, inside)).toBe(side);
  });

  it("stays dark until the junction is near", () => {
    const { level, before } = routed(find("left"));
    expect(npcSignal(level, before(SIGNAL_AHEAD_M + 1))).toBe("off");
    expect(SIGNAL_AHEAD_M).toBe(30);
  });

  it("follows the exit the route names, not the first one", () => {
    const left = find("left", false, true);
    const { level, before } = routed(left);
    const exits = left.junction.exits.find(
      (entry) => entry.from === left.connector.from,
    );
    const onward = left.junction.connectors.find(
      (c) =>
        c.from === left.connector.from &&
        c.fromLane === left.connector.fromLane &&
        c.turn === "straight",
    );
    const straight = exits && onward ? exits.to.indexOf(onward.to) : -1;
    if (straight < 0) throw new Error("no way straight on");
    const ahead = {
      ...level,
      traffic: level.traffic.map((spawn) => ({ ...spawn, exits: [straight] })),
    };
    expect(npcSignal(ahead, before(5))).toBe("off");
    expect(npcSignal(level, before(5))).toBe("left");
  });

  it("is dark for a vehicle whose route has ended", () => {
    const { level, before } = routed(find("right"));
    expect(npcSignal(level, { ...before(5), exitIndex: 3 })).toBe("off");
    expect(npcSignal(level, { ...before(5), spawn: 9 })).toBe("off");
  });

  it("signals right when leaving a roundabout and not while circling", () => {
    const leaving = routed(find("right", true));
    expect(npcSignal(leaving.level, leaving.inside)).toBe("right");
    const circling = town.junctions
      .filter((junction) => junction.roundabout)
      .flatMap((junction) =>
        junction.connectors
          .filter((c) => c.turn === "straight")
          .map((connector) => ({ junction, connector })),
      )[0];
    if (!circling) throw new Error("no ring connector");
    expect(
      npcSignal(town, {
        spawn: 0,
        exitIndex: 0,
        place: {
          kind: "connector",
          id: circling.connector.id,
          junctionId: circling.junction.id,
          pos: 0,
        },
      }),
    ).toBe("off");
  });
});
