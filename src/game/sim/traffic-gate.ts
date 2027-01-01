import type { Ahead } from "./exits";
import {
  boxTaken,
  crossedByCommitted,
  mustYield,
  standsFirst,
  type Others,
} from "./gates";
import type { Connector, Junction, Level } from "./level";
import { lightAt } from "./lights";
import type { Driver } from "./path";
import { letsOut, ringFull } from "./ring-room";
import { NPC_YIELD_GAP_TICKS } from "./tuning";

function beatsRed(
  { junction, connector }: Ahead,
  driver: Driver,
  toLine: number,
  tick: number,
): boolean {
  const { place, speed } = driver;
  const facing = place.kind === "segment" && place.id === connector.from;
  if (!facing || driver.couldStopOnYellow !== false || speed <= 0) return false;
  const ticks = Math.floor((toLine + speed - 1) / speed);
  return lightAt(junction, connector.from, tick + ticks) !== "red";
}

function facingNoRed(
  junction: Junction,
  connector: Connector,
  tick: number,
): Connector {
  const yieldTo = connector.yieldTo.filter((id) => {
    const from = junction.connectors[id]?.from;
    return from !== undefined && lightAt(junction, from, tick) !== "red";
  });
  return { ...connector, yieldTo };
}

export function shut(
  level: Level,
  ahead: Ahead,
  driver: Driver,
  others: Others,
  self: number,
  tick: number,
  brake: number,
  toLine: number,
): boolean {
  const { junction, connector } = ahead;
  const light = lightAt(junction, connector.from, tick);
  if (light === "red") return true;
  if (light === "yellow" && !beatsRed(ahead, driver, toLine, tick)) return true;
  const giving =
    junction.lights === null
      ? connector
      : facingNoRed(junction, connector, tick);
  return (
    boxTaken(level, junction, connector, others, self) ||
    ringFull(level, connector, others, self) ||
    letsOut(level, junction, connector, others, self) ||
    crossedByCommitted(level, junction, connector, others, self, brake) ||
    mustYield(level, junction, giving, others, self, NPC_YIELD_GAP_TICKS) ||
    standsFirst(level, junction, connector, others, self, tick)
  );
}
