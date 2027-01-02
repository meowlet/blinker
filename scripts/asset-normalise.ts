import { optimize, type CustomPlugin } from "svgo";

import { EXACT_CURVES } from "./asset-optimise";

type Attributes = Record<string, string>;

const PAINT_ATTRIBUTES = new Set([
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "fill-rule",
]);
const TEXT_ONLY =
  /^(font(-[a-z]+)*|-inkscape-font-specification|letter-spacing|word-spacing|line-height|text-anchor|text-align|writing-mode)$/;
const INERT_VALUES: Record<string, readonly string[]> = {
  opacity: ["1"],
  "fill-opacity": ["1"],
  "stroke-opacity": ["1"],
  "stroke-dasharray": ["none"],
  "stroke-dashoffset": ["0"],
  "paint-order": ["normal"],
  display: ["inline"],
  visibility: ["visible"],
  overflow: ["visible"],
};
const DROPPED_ATTRIBUTES = ["id", "version", "aria-label", "xml:space"];
const TEXT_ELEMENTS = /<(text|tspan|textPath|tref)[\s>/]/;

function declarations(style: string): [string, string][] {
  return style
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map((part): [string, string] => {
      const colon = part.indexOf(":");
      if (colon < 0) return [part, ""];
      return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
    });
}

export function styleToAttributes(
  attributes: Attributes,
  hasText: boolean,
): Attributes {
  const { style, ...rest } = attributes;
  if (style === undefined) return rest;
  const all = declarations(style);
  const result: Attributes = { ...rest };
  for (const [name, value] of all) {
    if (PAINT_ATTRIBUTES.has(name)) result[name] = value;
  }
  const onePaintOnly = result["fill"] === "none" || result["stroke"] === "none";
  const kept = all.filter(([name, value]) => {
    if (PAINT_ATTRIBUTES.has(name)) return false;
    if (TEXT_ONLY.test(name)) return hasText;
    if (name === "paint-order" && onePaintOnly) return false;
    return !INERT_VALUES[name]?.includes(value);
  });
  if (kept.length > 0) {
    result["style"] = kept.map(([name, value]) => `${name}:${value}`).join(";");
  }
  return result;
}

export function rectToPath(attributes: Attributes): string | null {
  const read = (name: string) =>
    attributes[name] === undefined ? undefined : Number(attributes[name]);
  const x = read("x") ?? 0;
  const y = read("y") ?? 0;
  const width = read("width");
  const height = read("height");
  if (width === undefined || height === undefined) return null;
  const rx = Math.min(read("rx") ?? read("ry") ?? 0, width / 2);
  const ry = Math.min(read("ry") ?? read("rx") ?? 0, height / 2);
  if (![x, y, width, height, rx, ry].every(Number.isFinite)) return null;
  const right = x + width;
  const bottom = y + height;
  if (rx === 0 || ry === 0) return `M${x} ${y}H${right}V${bottom}H${x}Z`;
  const arc = `A${rx} ${ry} 0 0 1 `;
  return [
    `M${x + rx} ${y}H${right - rx}`,
    `${arc}${right} ${y + ry}V${bottom - ry}`,
    `${arc}${right - rx} ${bottom}H${x + rx}`,
    `${arc}${x} ${bottom - ry}V${y + ry}`,
    `${arc}${x + rx} ${y}Z`,
  ].join("");
}

function tidy(hasText: boolean): CustomPlugin {
  return {
    name: "tidy-third-party",
    fn: () => ({
      element: {
        enter: (node, parent) => {
          node.attributes = styleToAttributes(node.attributes, hasText);
          for (const name of DROPPED_ATTRIBUTES) delete node.attributes[name];
          if (
            node.name === "svg" &&
            parent.type === "root" &&
            node.attributes["viewBox"] !== undefined
          ) {
            delete node.attributes["width"];
            delete node.attributes["height"];
          }
          if (node.name !== "rect") return;
          const d = rectToPath(node.attributes);
          if (d === null) return;
          node.name = "path";
          for (const name of ["x", "y", "width", "height", "rx", "ry"]) {
            delete node.attributes[name];
          }
          node.attributes["d"] = d;
        },
      },
    }),
  };
}

export function normaliseSvg(text: string): string {
  const { data } = optimize(text, {
    multipass: true,
    floatPrecision: 4,
    js2svg: { indent: 0, pretty: false },
    plugins: [
      "removeDoctype",
      "removeXMLProcInst",
      "removeComments",
      "removeMetadata",
      "removeEditorsNSData",
      tidy(TEXT_ELEMENTS.test(text)),
      { name: "convertShapeToPath", params: { convertArcs: true } },
      "moveGroupAttrsToElems",
      {
        name: "convertPathData",
        params: {
          applyTransforms: true,
          applyTransformsStroked: true,
          ...EXACT_CURVES,
        },
      },
      "collapseGroups",
      "removeEmptyContainers",
      "removeUselessDefs",
      "removeUnusedNS",
    ],
  });
  return `${data}\n`;
}
