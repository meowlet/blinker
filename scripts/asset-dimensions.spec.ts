import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { parseManifest } from "./asset-checks";
import { readDimensions, withDimensions } from "./asset-dimensions";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BUILT = join(ROOT, "public", "assets");

const CAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 214 450"><rect width="10" height="20"/></svg>\n`;

describe("withDimensions", () => {
  it("writes the viewBox size on the root as width and height", () => {
    expect(withDimensions(CAR)).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 214 450" width="214" height="450"><rect width="10" height="20"/></svg>\n`,
    );
  });

  it("keeps a fractional viewBox size as it is", () => {
    const text = withDimensions(CAR.replace("214 450", "62.5 80.25"));
    expect(readDimensions(text)).toEqual({
      viewBox: { width: 62.5, height: 80.25 },
      width: "62.5",
      height: "80.25",
    });
  });

  it("replaces a size in another unit and leaves the children alone", () => {
    const sized = CAR.replace("<svg ", `<svg width="702mm" height="50%" `);
    expect(withDimensions(sized)).toBe(withDimensions(CAR));
  });

  it("gives the same text when run on its own output", () => {
    expect(withDimensions(withDimensions(CAR))).toBe(withDimensions(CAR));
  });

  it.each([
    ["no viewBox", `<svg xmlns="http://www.w3.org/2000/svg"><g/></svg>`],
    ["an offset viewBox", CAR.replace("0 0 214", "5 0 214")],
    ["an empty viewBox", CAR.replace("214 450", "0 450")],
    ["no root", `<g><rect width="10" height="20"/></g>`],
  ])("refuses a drawing with %s", (_, text) => {
    expect(() => withDimensions(text)).toThrow();
  });
});

describe("the built assets", () => {
  const files = readdirSync(BUILT, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".svg"))
    .map((file) => file.split("\\").join("/"))
    .toSorted();

  it("are one svg for every manifest entry", () => {
    const manifest = parseManifest(
      JSON.parse(readFileSync(join(ROOT, "assets", "manifest.json"), "utf8")),
    );
    expect(files).toEqual(manifest.entries.map(({ file }) => file).toSorted());
    expect(files.length).toBeGreaterThan(0);
  });

  it("each carry a numeric width and height equal to the viewBox", () => {
    const wrong = files.filter((file) => {
      const { viewBox, width, height } = readDimensions(
        readFileSync(join(BUILT, file), "utf8"),
      );
      return (
        viewBox === null ||
        !(viewBox.width > 0) ||
        !(viewBox.height > 0) ||
        width !== String(viewBox.width) ||
        height !== String(viewBox.height)
      );
    });
    expect(wrong).toEqual([]);
  });
});
