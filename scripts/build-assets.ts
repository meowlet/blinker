import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { format } from "prettier";

import { checkManifest, checkSvg, parseManifest } from "./asset-checks";
import { withDimensions } from "./asset-dimensions";
import { renderAssetIds } from "./asset-ids";
import { normaliseSvg } from "./asset-normalise";
import { optimiseSvg } from "./asset-optimise";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = join(ROOT, "assets");
const OUTPUT = join(ROOT, "public", "assets");
const IDS_FILE = join(ROOT, "src", "game", "assets", "asset-ids.ts");
const THIRD_PARTY = ["signs/"];

function svgFiles(): string[] {
  return readdirSync(SOURCE, { recursive: true, encoding: "utf8" })
    .map((file) => file.split(sep).join("/"))
    .filter((file) => file.endsWith(".svg"))
    .toSorted();
}

function normalised(raw: string): string {
  try {
    return normaliseSvg(raw);
  } catch {
    return raw;
  }
}

function fail(errors: readonly string[]): never {
  console.error(`assets: ${errors.length} error(s)`);
  for (const error of errors) console.error(`  ${error}`);
  process.exit(1);
}

const manifest = parseManifest(
  JSON.parse(readFileSync(join(SOURCE, "manifest.json"), "utf8")),
);
if (manifest.errors.length > 0) fail(manifest.errors);

const files = svgFiles();
const errors = checkManifest(manifest.entries, files);
const outputs: { file: string; text: string }[] = [];
for (const entry of manifest.entries) {
  if (!files.includes(entry.file)) continue;
  const raw = readFileSync(join(SOURCE, entry.file), "utf8");
  const text = THIRD_PARTY.some((folder) => entry.file.startsWith(folder))
    ? normalised(raw)
    : raw;
  const problems = checkSvg(entry.file, text, entry);
  if (problems.length > 0) {
    errors.push(...problems);
    continue;
  }
  const optimised = optimiseSvg(text);
  const after = checkSvg(entry.file, optimised, entry);
  errors.push(...after.map((problem) => `${problem} (after svgo)`));
  if (after.length > 0) continue;
  outputs.push({ file: entry.file, text: withDimensions(optimised) });
}
if (errors.length > 0) fail(errors);

mkdirSync(OUTPUT, { recursive: true });
for (const item of readdirSync(OUTPUT)) {
  rmSync(join(OUTPUT, item), { recursive: true });
}
for (const { file, text } of outputs.toSorted((a, b) =>
  a.file < b.file ? -1 : 1,
)) {
  const target = join(OUTPUT, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
  console.log(`${relative(ROOT, target)}: ${text.length} bytes`);
}

mkdirSync(dirname(IDS_FILE), { recursive: true });
writeFileSync(
  IDS_FILE,
  await format(renderAssetIds(manifest.entries), {
    parser: "typescript",
    trailingComma: "all",
  }),
);
console.log(`${relative(ROOT, IDS_FILE)}: ${manifest.entries.length} asset(s)`);
