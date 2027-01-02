import { describe, expect, it } from "vitest";

import {
  checkManifest,
  checkSvg,
  parseManifest,
  type AssetEntry,
} from "./asset-checks";
import { optimiseSvg } from "./asset-optimise";
import { renderAssetIds } from "./asset-ids";

const CAR: AssetEntry = {
  id: "car",
  file: "vehicles/car.svg",
  widthM: 1.8,
  lengthM: 4.5,
  anchor: [0.5, 0],
  status: "draft",
};

function svg(body: string, viewBox = "0 0 180 450"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;
}

const BODY = `<rect x="6" y="6" width="168" height="438" rx="20" fill="#ffffff" stroke="#1b2430" stroke-width="12"/>`;

describe("checkSvg", () => {
  it("accepts a flat drawing made of whitelisted elements", () => {
    const text = svg(
      `<g fill="#1b2430">${BODY}<path d="M20 100h140v40H20z"/><circle cx="90" cy="300" r="10" fill="none"/></g>`,
    );
    expect(checkSvg(CAR.file, text, CAR)).toEqual([]);
  });

  it.each([
    ["script", `<script>alert(1)</script>`],
    ["image", `<image width="10" height="10"/>`],
    ["filter", `<filter><feGaussianBlur stdDeviation="2"/></filter>`],
    ["mask", `<mask><rect width="10" height="10" fill="#fff"/></mask>`],
    ["clipPath", `<clipPath><rect width="10" height="10"/></clipPath>`],
    ["text", `<text x="0" y="10">P</text>`],
    ["use", `<use/>`],
    ["style", `<style>rect{fill:red}</style>`],
    ["foreignObject", `<foreignObject width="10" height="10"/>`],
    ["linearGradient", `<linearGradient><stop offset="0"/></linearGradient>`],
  ])("rejects a <%s> element and names it", (name, body) => {
    const errors = checkSvg(CAR.file, svg(BODY + body), CAR);
    expect(errors.join("\n")).toContain(`vehicles/car.svg: <${name}>`);
  });

  it.each([
    ["style", `<rect width="10" height="10" style="fill:#fff"/>`],
    ["class", `<rect width="10" height="10" class="a"/>`],
    ["filter", `<rect width="10" height="10" filter="url(#f)"/>`],
    ["onclick", `<rect width="10" height="10" onclick="alert(1)"/>`],
    ["href", `<path d="M0 0h1" href="https://example.com/a.svg"/>`],
    ["transform", `<g transform="rotate(10)"/>`],
    ["id", `<rect id="a" width="10" height="10"/>`],
  ])("rejects the %s attribute and names its element", (name, body) => {
    const errors = checkSvg(CAR.file, svg(BODY + body), CAR);
    expect(errors.join("\n")).toMatch(
      new RegExp(`vehicles/car\\.svg: <\\w+> has the attribute ${name}`),
    );
  });

  it("rejects xlink:href, with or without its namespace", () => {
    const bound = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 180 450"><path d="M0 0h1" xlink:href="#a"/></svg>`;
    expect(checkSvg(CAR.file, bound, CAR).join("\n")).toContain(
      "<path> has the attribute xlink:href",
    );
    const unbound = svg(`<path d="M0 0h1" xlink:href="#a"/>`);
    expect(checkSvg(CAR.file, unbound, CAR)).toHaveLength(1);
  });

  it.each([
    ["a colour name", `fill="red"`],
    ["an rgb() colour", `fill="rgb(1,2,3)"`],
    ["a paint server", `stroke="url(#g)"`],
    ["an external URL", `fill="url(https://example.com/p.svg#g)"`],
  ])("rejects %s", (_, attribute) => {
    const errors = checkSvg(
      CAR.file,
      svg(`<rect width="10" height="10" ${attribute}/>`),
      CAR,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("<rect>");
  });

  it("rejects a viewBox whose aspect is more than 1% off the manifest", () => {
    const errors = checkSvg(CAR.file, svg(BODY, "0 0 180 440"), CAR);
    expect(errors.join("\n")).toContain("viewBox");
  });

  it("accepts a viewBox within 1% of the manifest's aspect", () => {
    expect(checkSvg(CAR.file, svg(BODY, "0 0 180 448"), CAR)).toEqual([]);
  });

  it("rejects a viewBox that does not start at 0 0, or is missing", () => {
    expect(checkSvg(CAR.file, svg(BODY, "10 0 180 450"), CAR)).toHaveLength(1);
    expect(
      checkSvg(CAR.file, `<svg xmlns="http://www.w3.org/2000/svg"/>`, CAR),
    ).toHaveLength(1);
  });

  it("rejects a doctype, loose text and a broken file", () => {
    const doctype = `<!DOCTYPE svg [<!ENTITY x "y">]>${svg(BODY)}`;
    expect(checkSvg(CAR.file, doctype, CAR).join("\n")).toContain("doctype");
    expect(checkSvg(CAR.file, svg(`${BODY}hello`), CAR)).toHaveLength(1);
    expect(checkSvg(CAR.file, `<svg><rect</svg>`, CAR)).toHaveLength(1);
    expect(checkSvg(CAR.file, `<g/>`, CAR).join("\n")).toContain("root");
  });
});

describe("lamps", () => {
  const LAMPS: NonNullable<AssetEntry["lamps"]> = {
    indicators: {
      frontLeft: [38, 44],
      frontRight: [142, 44],
      rearLeft: [30, 422],
      rearRight: [150, 422],
    },
    brakes: [
      [57, 430],
      [123, 430],
    ],
  };

  it("reads an entry with lamp points", () => {
    const entry = { ...CAR, lamps: LAMPS };
    expect(parseManifest({ assets: [entry] }).errors).toEqual([]);
    expect(checkSvg(CAR.file, svg(BODY), entry)).toEqual([]);
  });

  it.each([
    ["a missing corner", { ...LAMPS, indicators: { frontLeft: [38, 44] } }],
    ["a point that is not a pair", { ...LAMPS, brakes: [[57]] }],
    ["an unknown lamp", { ...LAMPS, fog: [[1, 2]] }],
  ])("rejects %s", (_, lamps) => {
    const result = parseManifest({ assets: [{ ...CAR, lamps }] });
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rejects a lamp point outside the viewBox and names it", () => {
    const entry: AssetEntry = {
      ...CAR,
      lamps: {
        ...LAMPS,
        indicators: { ...LAMPS.indicators, rearRight: [190, 422] },
        brakes: [[57, 460]],
      },
    };
    expect(checkSvg(CAR.file, svg(BODY), entry)).toEqual([
      "vehicles/car.svg: lamp indicators.rearRight [190, 422] is outside the viewBox 180×450",
      "vehicles/car.svg: lamp brakes[0] [57, 460] is outside the viewBox 180×450",
    ]);
  });

  it("writes the lamp points into the generated file", () => {
    const source = renderAssetIds([{ ...CAR, lamps: LAMPS }]);
    expect(source).toContain(`"frontLeft":[38,44]`);
    expect(source).toContain("lamps?:");
  });
});

describe("checkManifest", () => {
  it("accepts entries that match the files", () => {
    expect(checkManifest([CAR], [CAR.file])).toEqual([]);
  });

  it("rejects a duplicate id", () => {
    const twin = { ...CAR, file: "vehicles/twin.svg" };
    const errors = checkManifest([CAR, twin], [CAR.file, twin.file]);
    expect(errors).toEqual([`duplicate id "car"`]);
  });

  it("rejects an entry whose file is missing", () => {
    expect(checkManifest([CAR], [])).toEqual([
      `car: missing file vehicles/car.svg`,
    ]);
  });

  it("rejects a file that no entry lists", () => {
    expect(checkManifest([CAR], [CAR.file, "props/tree.svg"])).toEqual([
      `props/tree.svg: not in the manifest`,
    ]);
  });

  it("rejects two entries for one file", () => {
    const errors = checkManifest([CAR, { ...CAR, id: "car-2" }], [CAR.file]);
    expect(errors).toEqual([`car-2: vehicles/car.svg is already used by car`]);
  });
});

describe("parseManifest", () => {
  it("reads a valid manifest", () => {
    expect(parseManifest({ assets: [CAR] })).toEqual({
      entries: [CAR],
      errors: [],
    });
  });

  it.each([
    ["an id that is not kebab-case", { ...CAR, id: "Car_1" }],
    ["a file that is not a kebab-case .svg", { ...CAR, file: "Car.png" }],
    ["a file that leaves the folder", { ...CAR, file: "../car.svg" }],
    ["a size of zero", { ...CAR, widthM: 0 }],
    ["an anchor outside 0–1", { ...CAR, anchor: [0.5, 1.5] }],
    ["an unknown status", { ...CAR, status: "done" }],
    ["an unknown field", { ...CAR, license: "CC0" }],
  ])("rejects %s", (_, entry) => {
    const result = parseManifest({ assets: [entry] });
    expect(result.entries).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("optimiseSvg", () => {
  it("keeps the viewBox and stays inside the rules", () => {
    const text = svg(
      `<!-- note --><g>${BODY}<rect x="20" y="100" width="140" height="40" fill="#ff0000"/></g>`,
    );
    const out = optimiseSvg(text);
    expect(out).toContain(`viewBox="0 0 180 450"`);
    expect(out).not.toContain("note");
    expect(out).not.toContain("red");
    expect(out.length).toBeLessThan(text.length);
    expect(checkSvg(CAR.file, out, CAR)).toEqual([]);
  });

  it("gives the same bytes on every run", () => {
    const text = svg(BODY);
    expect(optimiseSvg(text)).toBe(optimiseSvg(text));
  });
});

describe("renderAssetIds", () => {
  it("lists the assets by id whatever the manifest order", () => {
    const bus = { ...CAR, id: "bus", file: "vehicles/bus.svg" };
    const source = renderAssetIds([CAR, bus]);
    expect(source).toBe(renderAssetIds([bus, CAR]));
    expect(source.indexOf(`"bus"`)).toBeLessThan(source.indexOf(`"car"`));
    expect(source).toContain("export type AssetId");
    expect(source).toContain("export const ASSET_IDS");
  });
});
