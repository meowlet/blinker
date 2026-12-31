import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { buildLevel } from "@/game/levels/build/build";
import type { LevelSource } from "@/game/levels/build/source";
import { validateLevel } from "@/game/levels/schema";
import { testTownSource } from "@/game/levels/src/test-town";
import type { Level } from "@/game/sim/level";

const SOURCES: LevelSource[] = [testTownSource];

function format(level: Level): string {
  const fields = Object.entries(level).map(([key, value]) => {
    const body =
      Array.isArray(value) && value.length > 0
        ? `[\n${value.map((item) => JSON.stringify(item)).join(",\n")}\n]`
        : JSON.stringify(value);
    return `${JSON.stringify(key)}:${body}`;
  });
  return `{\n${fields.join(",\n")}\n}\n`;
}

let failed = false;
for (const source of SOURCES) {
  const level = buildLevel(source);
  const errors = validateLevel(level);
  if (errors.length > 0) {
    failed = true;
    console.error(`${source.id}: ${errors.length} error(s)`);
    for (const error of errors) console.error(`  ${error}`);
    continue;
  }
  const file = fileURLToPath(
    new URL(`../src/game/levels/${source.id}.level.json`, import.meta.url),
  );
  const text = format(level);
  writeFileSync(file, text);
  console.log(`${source.id}: ${text.length} bytes`);
}
if (failed) process.exit(1);
