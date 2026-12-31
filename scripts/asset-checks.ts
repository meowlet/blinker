import { optimize, type CustomPlugin } from "svgo";
import { z } from "zod";

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FILE = /^([a-z0-9]+(-[a-z0-9]+)*\/)*[a-z0-9]+(-[a-z0-9]+)*\.svg$/;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const ASPECT_TOLERANCE = 0.01;

const unit = z.number().min(0).max(1);
const entrySchema = z.strictObject({
  id: z.string().regex(KEBAB),
  file: z.string().regex(FILE),
  widthM: z.number().positive(),
  lengthM: z.number().positive(),
  anchor: z.tuple([unit, unit]),
  status: z.enum(["draft", "approved"]),
});
const manifestSchema = z.strictObject({ assets: z.array(entrySchema) });

export type AssetEntry = z.infer<typeof entrySchema>;

const PAINT = new Set(["fill", "stroke"]);
const STYLE_ATTRIBUTES = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "fill-rule",
];
const GEOMETRY: Record<string, readonly string[]> = {
  svg: ["xmlns", "viewBox"],
  g: [],
  path: ["d"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  polygon: ["points"],
  polyline: ["points"],
  line: ["x1", "y1", "x2", "y2"],
};
const ELEMENTS = new Set(Object.keys(GEOMETRY));

export function parseManifest(data: unknown): {
  entries: AssetEntry[];
  errors: string[];
} {
  const result = manifestSchema.safeParse(data);
  if (result.success) return { entries: result.data.assets, errors: [] };
  return {
    entries: [],
    errors: result.error.issues.map(
      (issue) => `manifest ${issue.path.join(".")}: ${issue.message}`,
    ),
  };
}

export function checkManifest(
  entries: readonly AssetEntry[],
  files: readonly string[],
): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const users = new Map<string, string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) {
      errors.push(`duplicate id "${entry.id}"`);
    }
    ids.add(entry.id);
    const user = users.get(entry.file);
    if (user !== undefined && user !== entry.id) {
      errors.push(`${entry.id}: ${entry.file} is already used by ${user}`);
      continue;
    }
    users.set(entry.file, entry.id);
    if (!files.includes(entry.file)) {
      errors.push(`${entry.id}: missing file ${entry.file}`);
    }
  }
  for (const file of files) {
    if (!users.has(file)) errors.push(`${file}: not in the manifest`);
  }
  return errors;
}

function viewBoxError(value: string | undefined, entry: AssetEntry): string {
  if (value === undefined) return "<svg> has no viewBox";
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [minX, minY, width, height] = parts;
  if (
    parts.length !== 4 ||
    minX !== 0 ||
    minY !== 0 ||
    width === undefined ||
    height === undefined ||
    !(width > 0) ||
    !(height > 0)
  ) {
    return `viewBox "${value}" is not "0 0 W H"`;
  }
  const expected = entry.widthM / entry.lengthM;
  const off = Math.abs(width / height / expected - 1);
  if (off <= ASPECT_TOLERANCE) return "";
  return `viewBox ${width}×${height} differs from ${entry.widthM} m × ${entry.lengthM} m by ${(off * 100).toFixed(1)}%`;
}

function checker(entry: AssetEntry, report: (problem: string) => void) {
  const plugin: CustomPlugin = {
    name: "check-asset-rules",
    fn: () => ({
      doctype: { enter: () => report("has a doctype") },
      cdata: { enter: () => report("has a CDATA section") },
      instruction: {
        enter: (node) => {
          if (node.name !== "xml")
            report(`has the instruction <?${node.name}?>`);
        },
      },
      text: {
        enter: (node) => {
          if (node.value.trim() !== "") report("has text outside an element");
        },
      },
      element: {
        enter: (node, parent) => {
          const { name } = node;
          if (parent.type === "root") {
            if (name !== "svg") report(`root element is <${name}>, not <svg>`);
            else {
              const problem = viewBoxError(node.attributes["viewBox"], entry);
              if (problem !== "") report(problem);
            }
          } else if (name === "svg") {
            report("<svg> is nested");
          }
          if (!ELEMENTS.has(name)) {
            report(`<${name}> is not an allowed element`);
            return;
          }
          const allowed = [
            ...(GEOMETRY[name] ?? []),
            ...(name === "svg" ? [] : STYLE_ATTRIBUTES),
          ];
          for (const [attribute, value] of Object.entries(node.attributes)) {
            if (!allowed.includes(attribute)) {
              report(`<${name}> has the attribute ${attribute}`);
            } else if (
              PAINT.has(attribute) &&
              value !== "none" &&
              !HEX.test(value)
            ) {
              report(`<${name}> has ${attribute}="${value}", not a hex colour`);
            } else if (attribute === "xmlns" && value !== SVG_NAMESPACE) {
              report(`<${name}> has xmlns="${value}"`);
            }
          }
        },
      },
    }),
  };
  return plugin;
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export function checkSvg(
  file: string,
  text: string,
  entry: AssetEntry,
): string[] {
  const errors: string[] = [];
  const report = (problem: string) => errors.push(`${file}: ${problem}`);
  try {
    optimize(text, { plugins: [checker(entry, report)] });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    report(`cannot be read: ${reason.split("\n")[0] ?? ""}`);
  }
  if (errors.length === 0 && !/<svg[\s>]/.test(text)) {
    report("root element is missing");
  }
  return errors;
}

export function optimiseSvg(text: string): string {
  const { data } = optimize(text, {
    multipass: true,
    floatPrecision: 2,
    js2svg: { indent: 0, pretty: false },
    plugins: [
      {
        name: "preset-default",
        params: {
          overrides: {
            convertColors: {
              names2hex: true,
              shorthex: true,
              shortname: false,
            },
            convertShapeToPath: false,
            convertTransform: false,
            inlineStyles: false,
            minifyStyles: false,
            mergeStyles: false,
            cleanupIds: false,
          },
        },
      },
    ],
  });
  return `${data}\n`;
}

export function renderAssetIds(entries: readonly AssetEntry[]): string {
  const sorted = entries.toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const ids = sorted.map((entry) => JSON.stringify(entry.id)).join(", ");
  const rows = sorted.map(
    ({ id, file, widthM, lengthM, anchor, status }) =>
      `${JSON.stringify(id)}: ${JSON.stringify({ file, widthM, lengthM, anchor, status })},`,
  );
  return [
    `export const ASSET_IDS = [${ids}] as const;`,
    ``,
    `export type AssetId = (typeof ASSET_IDS)[number];`,
    ``,
    `export type AssetInfo = {`,
    `  readonly file: string;`,
    `  readonly widthM: number;`,
    `  readonly lengthM: number;`,
    `  readonly anchor: readonly [number, number];`,
    `  readonly status: "draft" | "approved";`,
    `};`,
    ``,
    `export const ASSETS: Record<AssetId, AssetInfo> = {`,
    ...rows,
    `};`,
    ``,
  ].join("\n");
}
