import type { Level } from "../level";
import { lightAt } from "../lights";
import type { RunState } from "../run-state";
import { seconds } from "../units";

export const RED_MARGIN_TICKS = seconds(1.5);

export function ticksBeforeGreen(level: Level, end: RunState): number | null {
  const fine = end.penalties.find(({ code }) => code === "RED_LIGHT");
  const junction = level.junctions.find(({ lights }) => lights !== null);
  const from = level.guide.find(
    (id) => level.segments[id]?.to === junction?.id,
  );
  if (!fine || !junction || from === undefined) return null;
  let ticks = 0;
  while (lightAt(junction, from, fine.tick + ticks) !== "green") ticks += 1;
  return ticks;
}
