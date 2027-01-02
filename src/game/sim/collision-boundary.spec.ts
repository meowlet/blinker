import { describe, expect, it } from "vitest";

import { buildLevel } from "@/game/levels/build/build";
import { crossroads } from "@/game/levels/src/fixtures";

import { connectorOf, junctionOf, segmentOf } from "./level";
import type { Place, RunState } from "./run-state";
import {
  drive,
  driveUntil,
  startInLane,
  withNpcs,
  type NpcSeed,
} from "./testing";
import { CAR_LENGTH } from "./tuning";
import { kmh, metres } from "./units";

const cross = buildLevel(crossroads());
const SOUTH = 0;
const NORTH = 4;
const STRAIGHT = 2;
const LINE = segmentOf(cross, SOUTH).length;
const ACROSS = connectorOf(junctionOf(cross, 0), STRAIGHT).length;

const onConnector = (pos: number, id = STRAIGHT): Place => ({
  kind: "connector",
  junctionId: 0,
  id,
  pos,
});
const onRoad = (id: number, pos: number, lane = 0): Place => ({
  kind: "segment",
  id,
  lane,
  pos,
});

function meet(
  car: Place,
  npc: Place,
  tailOn?: "car" | "npc",
  came = STRAIGHT,
): RunState {
  const from = startInLane(cross);
  const seed: NpcSeed = {
    segmentId: SOUTH,
    pos: 0,
    kmh: 0,
    place: npc,
    ...(tailOn === "npc" ? { via: came } : {}),
  };
  const via = tailOn === "car" ? came : null;
  const placed = withNpcs(
    cross,
    { ...from, car: { ...from.car, place: car, via } },
    [seed],
  );
  return drive(placed.level, [], 1, placed.state);
}

describe("a vehicle whose front is on a connector and whose tail is still in its lane", () => {
  const atLine = onRoad(SOUTH, LINE);

  it("is hit by a car that drives into the tail", () => {
    expect(meet(atLine, onConnector(CAR_LENGTH - 1)).status).toBe("crashed");
    const behind = onRoad(SOUTH, LINE - metres(1));
    expect(meet(behind, onConnector(metres(2))).status).toBe("crashed");
  });

  it("is hit whichever way it turns out of the lane", () => {
    expect(meet(atLine, onConnector(metres(2), 3)).status).toBe("crashed");
    expect(meet(atLine, onConnector(metres(2), 1)).status).toBe("crashed");
  });

  it("is clear of the lane once its tail has crossed the line", () => {
    expect(meet(atLine, onConnector(CAR_LENGTH)).status).toBe("running");
  });

  it("is not in the way of a car in the other lane", () => {
    const beside = onRoad(SOUTH, LINE, 1);
    expect(meet(beside, onConnector(metres(2))).status).toBe("running");
    expect(meet(atLine, onConnector(metres(2), 6)).status).toBe("running");
  });

  it("is hit just the same when the car is the one in front", () => {
    const behind = onRoad(SOUTH, LINE - metres(1));
    expect(meet(onConnector(metres(2)), behind).status).toBe("crashed");
    expect(meet(onConnector(CAR_LENGTH), onRoad(SOUTH, LINE)).status).toBe(
      "running",
    );
  });
});

describe("a vehicle whose front is on the next segment and whose tail is still on the connector", () => {
  const nearEnd = onConnector(ACROSS - metres(1));

  it("is hit by a car that follows it on the connector", () => {
    const tailIn = CAR_LENGTH - metres(1) - 1;
    expect(meet(nearEnd, onRoad(NORTH, tailIn), "npc").status).toBe("crashed");
    expect(meet(onRoad(NORTH, tailIn), nearEnd, "car").status).toBe("crashed");
  });

  it("is clear of the connector once its tail has left it", () => {
    const clear = CAR_LENGTH - metres(1);
    expect(meet(nearEnd, onRoad(NORTH, clear), "npc").status).toBe("running");
  });

  it("is not in the way when it is in another lane of that segment", () => {
    const beside = onRoad(NORTH, metres(1), 1);
    expect(meet(nearEnd, beside, "npc", 6).status).toBe("running");
  });
});

describe("a car that follows a crawling vehicle through a junction", () => {
  const starts: [string, Place][] = [
    ["before the line", onRoad(SOUTH, LINE - metres(3))],
    ["at the line", onRoad(SOUTH, LINE)],
    ["just over the line", onConnector(metres(1))],
    ["in the middle", onConnector(metres(12))],
    ["at the end of the connector", onConnector(ACROSS - metres(1))],
    ["just on the next segment", onRoad(NORTH, metres(1))],
  ];

  it.each(starts)("cannot drive through it when it is %s", (_, place) => {
    const from = startInLane(cross, { pos: LINE - metres(30), speed: kmh(30) });
    const { level, state } = withNpcs(cross, from, [
      { segmentId: SOUTH, pos: 0, kmh: 2, exits: [2], place, via: STRAIGHT },
    ]);
    const end = driveUntil(level, state, (s) => s.status !== "running");
    expect(end.status).toBe("crashed");
    expect(end.npcs).toHaveLength(1);
  });
});
