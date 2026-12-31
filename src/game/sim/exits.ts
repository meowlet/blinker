import type { Command } from "./commands";
import { segmentOf, type Connector, type Junction, type Level } from "./level";
import type { Car } from "./run-state";

export type Ahead = { junction: Junction; connector: Connector };

function exitsAhead(level: Level, segmentId: number) {
  const junction = level.junctions[segmentOf(level, segmentId).to];
  const exits = junction?.exits.find((entry) => entry.from === segmentId);
  return junction && exits ? { junction, exits } : null;
}

export function defaultExit(level: Level, segmentId: number): number | null {
  return exitsAhead(level, segmentId)?.exits.straight ?? null;
}

function shifted(
  level: Level,
  segmentId: number,
  exit: number | null,
  by: number,
) {
  const ahead = exitsAhead(level, segmentId);
  if (!ahead || ahead.exits.to.length === 0) return exit;
  const { junction, exits } = ahead;
  const last = exits.to.length - 1;
  if (exit !== null) return Math.min(last, Math.max(0, exit + by));
  if (by > 0) return last;
  const leftmost = exits.to.findIndex(
    (to) =>
      !junction.connectors.some(
        (c) => c.from === segmentId && c.to === to && c.turn === "uturn",
      ),
  );
  return leftmost === -1 ? null : leftmost;
}

export function chooseExit(
  level: Level,
  car: Car,
  presses: readonly Command[],
): Car {
  const { place } = car;
  if (place.kind !== "segment") return car;
  let exit = car.exit;
  for (const command of presses) {
    if (command === "exitLeft") exit = shifted(level, place.id, exit, -1);
    else if (command === "exitRight") exit = shifted(level, place.id, exit, 1);
  }
  return exit === car.exit ? car : { ...car, exit };
}

export function connectorAhead(
  level: Level,
  segmentId: number,
  lane: number,
  exit: number | null,
): Ahead | null {
  const ahead = exitsAhead(level, segmentId);
  if (!ahead || exit === null) return null;
  const { junction, exits } = ahead;
  const from = (index: number | null): Connector | undefined => {
    const to = index === null ? undefined : exits.to[index];
    return junction.connectors.find(
      (c) => c.from === segmentId && c.fromLane === lane && c.to === to,
    );
  };
  const connector = from(exit) ?? from(exits.straight);
  return connector ? { junction, connector } : null;
}
