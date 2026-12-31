import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { z } from "zod";

const API = "https://commons.wikimedia.org/w/api.php";
const DOWNLOAD_HOST = "upload.wikimedia.org";
const USER_AGENT = "sign-fetcher/1.0";
const DELAY_MS = 1500;
const MAX_WAIT_S = 60;
const SVG_MIME = "image/svg+xml";
const TITLE =
  /^File:Vietnam road sign (.+?)(?: \(QCVN 41-(\d{4})-[^)]*\))?\.([A-Za-z]+)$/;

const entrySchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  file: z.string().min(1),
  out: z.string().min(1),
});
export type SignEntry = z.infer<typeof entrySchema>;

const searchSchema = z.object({
  continue: z.object({ sroffset: z.number() }).optional(),
  query: z.object({ search: z.array(z.object({ title: z.string() })) }),
});

const errorSchema = z.object({
  error: z.object({ code: z.string(), info: z.string() }),
});

const infoSchema = z.object({
  query: z.object({
    pages: z.record(
      z.string(),
      z.object({
        title: z.string(),
        missing: z.unknown().optional(),
        imageinfo: z
          .array(
            z.object({ url: z.string(), mime: z.string(), sha1: z.string() }),
          )
          .optional(),
      }),
    ),
  }),
});

type ParsedTitle = { stem: string; standard: number | null; svg: boolean };

function parseTitle(title: string): ParsedTitle | null {
  const match = TITLE.exec(title);
  const stem = match?.[1];
  const extension = match?.[3];
  if (!stem || !extension) return null;
  return {
    stem: stem.replaceAll(/[.\s]/g, ""),
    standard: match[2] ? Number(match[2]) : null,
    svg: extension.toLowerCase() === "svg",
  };
}

function parsed(title: string): ParsedTitle {
  const result = parseTitle(title);
  if (!result) throw new Error(`not a road sign title: ${title}`);
  return result;
}

export function signKey(title: string): string {
  return parsed(title).stem.toLowerCase();
}

export function outName(title: string): string {
  const name = signKey(title).replace(/^([a-z]+)(?=\d)/, "$1-");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name))
    throw new Error(`cannot build a file name from: ${title}`);
  return `${name}.svg`;
}

export function chooseTitle(
  key: string,
  titles: readonly string[],
): { title: string; standard: number | null } {
  const candidates = titles.flatMap((title) => {
    const info = parseTitle(title);
    return info?.svg && info.stem.toLowerCase() === key
      ? [{ title, standard: info.standard }]
      : [];
  });
  const current = candidates.filter((c) => c.standard === null);
  if (current.length > 1)
    throw new Error(
      `ambiguous: ${current.map((c) => c.title).join(", ")} all match ${key}`,
    );
  const best =
    current[0] ??
    candidates.toSorted((a, b) => (b.standard ?? 0) - (a.standard ?? 0))[0];
  if (!best) throw new Error(`no svg file on Commons matches ${key}`);
  return best;
}

export function fileInfo(
  response: unknown,
  title: string,
): { url: string; sha1: string } {
  const result = infoSchema.safeParse(response);
  if (!result.success)
    throw new Error(`unexpected API answer for ${title}: ${result.error}`);
  const page = Object.values(result.data.query.pages).find(
    (p) => p.title === title,
  );
  const info = page?.imageinfo?.[0];
  if (!page || page.missing !== undefined || !info)
    throw new Error(`file not found on Commons: ${title}`);
  if (info.mime !== SVG_MIME)
    throw new Error(`${title} is ${info.mime}, not ${SVG_MIME}`);
  const url = new URL(info.url);
  if (url.protocol !== "https:" || url.hostname !== DOWNLOAD_HOST)
    throw new Error(`${title} would download from ${url.origin}`);
  return { url: info.url, sha1: info.sha1 };
}

export function parseCodes(json: unknown): SignEntry[] {
  const entries = z.array(entrySchema).parse(json);
  const seen = new Set<string>();
  for (const entry of entries) {
    const expected = outName(entry.file);
    if (entry.out !== expected)
      throw new Error(
        `${entry.code}: out is ${entry.out}, expected ${expected}`,
      );
    if (seen.has(entry.out))
      throw new Error(`${entry.code}: ${entry.out} is written twice`);
    seen.add(entry.out);
  }
  return entries;
}

let limitedForS = 0;

async function get(url: string, retry = true): Promise<Response> {
  if (limitedForS > 0)
    throw new Error(`not asked: rate limited for ${limitedForS} s`);
  await sleep(DELAY_MS);
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  const wait = Number(response.headers.get("retry-after"));
  if (response.status === 429 && retry && wait > 0 && wait <= MAX_WAIT_S) {
    console.log(`rate limited, waiting ${wait} s`);
    await sleep(wait * 1000);
    return get(url, false);
  }
  if (response.status === 429) {
    limitedForS = wait > 0 ? wait : MAX_WAIT_S;
    throw new Error(`rate limited, retry after ${limitedForS} s: ${url}`);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response;
}

async function api(params: Record<string, string>): Promise<unknown> {
  const query = new URLSearchParams({ ...params, format: "json" });
  const response = await get(`${API}?${query}`);
  const body: unknown = await response.json();
  const failed = errorSchema.safeParse(body);
  if (failed.success)
    throw new Error(
      `Commons API error ${failed.data.error.code}: ${failed.data.error.info}`,
    );
  return body;
}

async function titlesFrom(offset: number): Promise<string[]> {
  const page = searchSchema.parse(
    await api({
      action: "query",
      list: "search",
      srsearch: 'intitle:"Vietnam road sign"',
      srnamespace: "6",
      srlimit: "500",
      sroffset: String(offset),
    }),
  );
  const titles = page.query.search.map((hit) => hit.title);
  const next = page.continue?.sroffset;
  return next === undefined ? titles : [...titles, ...(await titlesFrom(next))];
}

async function download(
  entry: SignEntry,
  titles: readonly string[],
  infos: unknown,
) {
  const chosen = chooseTitle(signKey(entry.file), titles);
  if (chosen.title !== entry.file)
    throw new Error(`Commons now has ${chosen.title}; update codes.json`);
  const { url, sha1 } = fileInfo(infos, entry.file);
  const target = new URL(entry.out, SIGNS_DIR);
  const note = chosen.standard ? ` (QCVN 41:${chosen.standard})` : "";
  if (existsSync(target) && sha1Of(readFileSync(target)) === sha1) {
    console.log(`${entry.code} → ${entry.out}: up to date${note}`);
    return;
  }
  const bytes = new Uint8Array(await (await get(url)).arrayBuffer());
  if (sha1Of(bytes) !== sha1)
    throw new Error("the download does not match the sha1 Commons reports");
  if (!new TextDecoder().decode(bytes).includes("<svg"))
    throw new Error("the download has no <svg element");
  writeFileSync(target, bytes);
  console.log(`${entry.code} → ${entry.out}: ${bytes.length} bytes${note}`);
}

function sha1Of(bytes: Uint8Array): string {
  return createHash("sha1").update(bytes).digest("hex");
}

const SIGNS_DIR = new URL("../assets/signs/", import.meta.url);

async function main() {
  const codes: unknown = JSON.parse(
    readFileSync(new URL("codes.json", SIGNS_DIR), "utf8"),
  );
  const entries = parseCodes(codes);
  mkdirSync(fileURLToPath(SIGNS_DIR), { recursive: true });
  const titles = await titlesFrom(0);
  console.log(`${titles.length} road sign files on Commons`);
  const infos = await api({
    action: "query",
    titles: entries.map((entry) => entry.file).join("|"),
    prop: "imageinfo",
    iiprop: "url|mime|sha1",
  });
  const failures: string[] = [];
  await entries.reduce(
    (earlier, entry) =>
      earlier
        .then(() => download(entry, titles, infos))
        .catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : String(error);
          failures.push(`${entry.code} (${entry.file}): ${reason}`);
        }),
    Promise.resolve(),
  );
  if (failures.length === 0) return;
  console.error(`${failures.length} sign(s) not downloaded:`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

if (import.meta.main)
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
