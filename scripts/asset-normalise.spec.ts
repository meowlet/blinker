import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { checkSvg, type AssetEntry } from "./asset-checks";
import { optimiseSvg } from "./asset-optimise";
import { normaliseSvg, rectToPath, styleToAttributes } from "./asset-normalise";

const SQUARE: AssetEntry = {
  id: "sign",
  file: "signs/sign.svg",
  widthM: 0.7,
  lengthM: 0.7,
  anchor: [0.5, 0.5],
  status: "draft",
};

function doc(body: string, viewBox = "0 0 100 100"): string {
  return `<?xml version="1.0"?><!-- Created with Inkscape --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="100mm" height="100mm" viewBox="${viewBox}" version="1.1" id="svg8" inkscape:version="0.92"><defs id="defs2"/><sodipodi:namedview id="base" pagecolor="#ffffff"/><metadata id="m"><x/></metadata>${body}</svg>`;
}

function built(body: string): string {
  const out = optimiseSvg(normaliseSvg(doc(body)));
  expect(checkSvg(SQUARE.file, out, SQUARE)).toEqual([]);
  return out;
}

describe("styleToAttributes", () => {
  it("turns paint declarations into attributes and drops inert ones", () => {
    expect(
      styleToAttributes(
        {
          style:
            "opacity:1;fill:#f00a0a;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:3;stroke-dasharray:none;stroke-opacity:1;paint-order:stroke fill markers",
          cx: "5",
        },
        false,
      ),
    ).toEqual({
      cx: "5",
      fill: "#f00a0a",
      "fill-rule": "nonzero",
      stroke: "none",
      "stroke-width": "3",
    });
  });

  it("lets the style win over an attribute of the same name", () => {
    expect(
      styleToAttributes({ fill: "#000000", style: "fill:#ffffff" }, false),
    ).toEqual({ fill: "#ffffff" });
  });

  it("drops font declarations only when the file has no text", () => {
    const attributes = { style: "font-family:Giaothong1;letter-spacing:0px" };
    expect(styleToAttributes(attributes, false)).toEqual({});
    expect(styleToAttributes(attributes, true)).toEqual({
      style: "font-family:Giaothong1;letter-spacing:0px",
    });
  });

  it.each([
    ["a real opacity", "opacity:0.5"],
    ["a dash pattern", "stroke-dasharray:4 2"],
    ["an unknown declaration", "mix-blend-mode:multiply"],
    [
      "a paint order on a shape with both fill and stroke",
      "fill:#fff;stroke:#000;paint-order:stroke fill markers",
    ],
    ["a paint order whose fill is inherited", "paint-order:stroke"],
  ])("keeps %s in the style", (_, style) => {
    expect(styleToAttributes({ style }, false)["style"]).toBeDefined();
  });
});

describe("rectToPath", () => {
  it("draws a plain rectangle", () => {
    expect(rectToPath({ x: "1", y: "2", width: "10", height: "20" })).toBe(
      "M1 2H11V22H1Z",
    );
  });

  it("draws round corners, one radius standing for both", () => {
    const d =
      "M3 0H7A3 3 0 0 1 10 3V17A3 3 0 0 1 7 20H3A3 3 0 0 1 0 17V3A3 3 0 0 1 3 0Z";
    expect(rectToPath({ width: "10", height: "20", rx: "3" })).toBe(d);
    expect(rectToPath({ width: "10", height: "20", ry: "3" })).toBe(d);
  });

  it("limits a radius to half the side", () => {
    expect(rectToPath({ width: "10", height: "4", rx: "9", ry: "9" })).toBe(
      "M5 0H5A5 2 0 0 1 10 2V2A5 2 0 0 1 5 4H5A5 2 0 0 1 0 2V2A5 2 0 0 1 5 0Z",
    );
  });

  it("gives nothing for a size it cannot read", () => {
    expect(rectToPath({ width: "10%", height: "4" })).toBeNull();
    expect(rectToPath({ width: "10" })).toBeNull();
  });
});

describe("normaliseSvg", () => {
  it("removes editor data, ids and the size in millimetres", () => {
    const out = built(
      `<g inkscape:label="Layer 1" id="layer1"><rect id="r" x="10" y="10" width="20" height="20" style="fill:#ff0000"/></g>`,
    );
    expect(out).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#f00" d="M10 10h20v20H10Z"/></svg>\n`,
    );
  });

  it("bakes a layer translate into the coordinates", () => {
    const out = built(
      `<g transform="translate(5,40)"><rect x="0" y="-40" width="10" height="10" style="fill:#000000"/></g>`,
    );
    expect(out).toContain(`d="M5 0h10v10H5Z"`);
  });

  it("bakes a mirror matrix and nested transforms", () => {
    const out = built(
      `<g transform="translate(0,10)"><g transform="matrix(-1,0,0,1,100,0)"><rect x="0" y="0" width="10" height="20" style="fill:#000000"/></g></g>`,
    );
    expect(out).toContain(`d="M100 10H90v20h10Z"`);
  });

  it("bakes a rotation on a shape", () => {
    const out = built(
      `<rect x="10" y="-30" width="20" height="10" transform="rotate(90)" style="fill:#000000"/>`,
    );
    expect(out).toContain(`d="M30 10v20H20V10Z"`);
  });

  it("turns a moved circle and a moved round rectangle into paths", () => {
    const out = built(
      `<g transform="translate(10,10)"><circle cx="40" cy="40" r="30" style="fill:#0046aa"/><rect x="30" y="30" width="20" height="20" rx="5" ry="5" style="fill:#ffffff"/></g>`,
    );
    expect(out).not.toContain("<circle");
    expect(out).not.toContain("<rect");
    expect(out).toMatch(/M50 20a30 30 0 1 0 0 60/);
  });

  it("keeps a stroked outline and moves it", () => {
    const out = built(
      `<g transform="translate(10,10)"><path d="M0 0L50 0L25 40Z" style="fill:none;stroke:#f00a0a;stroke-width:6;stroke-linejoin:round"/></g>`,
    );
    expect(out).toContain(`stroke="#f00a0a"`);
    expect(out).toContain(`stroke-width="6"`);
    expect(out).toContain("M10 10");
  });

  it.each([
    ["text", `<text x="1" y="9" style="font-family:A">50</text>`],
    ["a real opacity", `<rect width="9" height="9" style="opacity:0.5"/>`],
    [
      "a stroke under an uneven scale",
      `<path d="M0 0h9" transform="scale(2,1)" style="fill:none;stroke:#000000;stroke-width:2"/>`,
    ],
    ["a script", `<script>alert(1)</script>`],
    ["a link", `<path d="M0 0h9" href="https://example.com/x.svg"/>`],
  ])("leaves %s for the checks to refuse", (_, body) => {
    const out = normaliseSvg(doc(body));
    expect(checkSvg(SQUARE.file, out, SQUARE).length).toBeGreaterThan(0);
  });

  it("gives the same bytes on every run", () => {
    const text = doc(`<circle cx="50" cy="50" r="40" style="fill:#f00a0a"/>`);
    expect(normaliseSvg(text)).toBe(normaliseSvg(text));
  });
});

describe("the fetched road signs", () => {
  const folder = fileURLToPath(new URL("../assets/signs/", import.meta.url));
  const files = readdirSync(folder).filter((file) => file.endsWith(".svg"));

  it("are all here", () => {
    expect(files.length).toBeGreaterThanOrEqual(8);
  });

  it.each(files)("%s passes the strict checks once normalised", (file) => {
    const text = readFileSync(`${folder}${file}`, "utf8");
    const out = optimiseSvg(normaliseSvg(text));
    const [, , width = 1, height = 1] = (
      /viewBox="([^"]+)"/.exec(out)?.[1] ?? ""
    )
      .split(" ")
      .map(Number);
    const entry = { ...SQUARE, widthM: width / 1000, lengthM: height / 1000 };
    expect(checkSvg(`signs/${file}`, out, entry)).toEqual([]);
  });
});
