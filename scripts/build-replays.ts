import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { loadLevel } from "@/game/levels";
import type { Replay } from "@/game/sim/commands";
import { encodeReplay } from "@/game/sim/replay";
import {
  RED_MARGIN_TICKS,
  ticksBeforeGreen,
} from "@/game/sim/replays/red-margin";
import { outcomeOf, traceReplay } from "@/game/sim/replays/trace";
import { scoreRun } from "@/game/sim/score";
import { LAWFUL, pilot, type Habits } from "@/game/sim/testing-pilot";
import { fly } from "@/game/sim/testing-route";

const town = loadLevel("test-town");

const RUNS: [string, Habits][] = [
  ["test-town-clean", LAWFUL],
  ["test-town-reckless", { lights: false, signals: false, overKmh: 20 }],
  ["test-town-red", { ...LAWFUL, lights: false }],
];

function path(name: string): string {
  return fileURLToPath(
    new URL(`../src/game/sim/replays/${name}.json`, import.meta.url),
  );
}

function format({ events, ...rest }: Replay): string {
  const head = JSON.stringify(rest).slice(0, -1);
  const rows = events.map((row) => JSON.stringify(row)).join(",\n");
  return `${head},"events":[\n${rows}\n]}\n`;
}

for (const [name, habits] of RUNS) {
  const { events } = fly(town, (state) => pilot(town, state, habits));
  const replay = encodeReplay(town.id, events);
  const { end, trace } = traceReplay(town, replay);
  const { status, ticks, totalMs, stars } = scoreRun(town, end);
  const early = ticksBeforeGreen(town, end);
  if (name === "test-town-red" && (early === null || early < RED_MARGIN_TICKS))
    throw new Error(
      `${name} must run its red light at least ${RED_MARGIN_TICKS} ticks before green, got ${early}`,
    );
  writeFileSync(path(name), format(replay));
  writeFileSync(path(`${name}.expected`), `${outcomeOf(town, replay)}\n`);
  console.log(
    `${name}: ${events.length} events, ${status} after ${ticks} ticks, ` +
      `${end.penalties.length} penalties, total ${totalMs} ms, ${stars} stars, ` +
      `trace ${trace}`,
  );
}
