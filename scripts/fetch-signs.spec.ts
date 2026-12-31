import { describe, expect, it } from "vitest";

import {
  chooseTitle,
  fileInfo,
  outName,
  parseCodes,
  signKey,
} from "./fetch-signs";

const OLD_2016 = "File:Vietnam road sign P.134 (QCVN 41-2016-BGTVT).svg";
const OLD_2019 = "File:Vietnam road sign P.134 (QCVN 41-2019-BGTVT).svg";
const PLAIN = "File:Vietnam road sign P134.svg";

function response(info: Record<string, unknown> | null, title = PLAIN) {
  return {
    query: {
      pages: {
        "1": info ? { title, imageinfo: [info] } : { title, missing: "" },
      },
    },
  };
}

const SVG_INFO = {
  url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Vietnam_road_sign_P134.svg",
  mime: "image/svg+xml",
  sha1: "0a1b2c3d4e5f60718293a4b5c6d7e8f901234567",
};

describe("signKey", () => {
  it("is the same for dotted, suffixed and plain titles of one sign", () => {
    expect(signKey(PLAIN)).toBe("p134");
    expect(signKey(OLD_2016)).toBe("p134");
    expect(signKey("File:Vietnam road sign P127-50.svg")).toBe("p127-50");
  });

  it("keeps different signs apart", () => {
    expect(signKey("File:Vietnam road sign P127-5.svg")).not.toBe(
      signKey("File:Vietnam road sign P127-50.svg"),
    );
    expect(signKey("File:Vietnam road sign P131b-2.svg")).not.toBe(
      signKey("File:Vietnam road sign P131b.svg"),
    );
  });
});

describe("chooseTitle", () => {
  it("prefers the title with no standard suffix", () => {
    expect(chooseTitle("p134", [OLD_2016, PLAIN, OLD_2019])).toEqual({
      title: PLAIN,
      standard: null,
    });
  });

  it("takes the newest standard when every candidate has a suffix", () => {
    expect(chooseTitle("p134", [OLD_2016, OLD_2019])).toEqual({
      title: OLD_2019,
      standard: 2019,
    });
  });

  it("skips a png even when it is the only unsuffixed file", () => {
    expect(
      chooseTitle("p134", ["File:Vietnam road sign P134.png", OLD_2016]),
    ).toEqual({ title: OLD_2016, standard: 2016 });
  });

  it("ignores the titles of other signs", () => {
    expect(() =>
      chooseTitle("p134", ["File:Vietnam road sign P135.svg"]),
    ).toThrow(/p134/);
  });

  it("fails when there is no candidate", () => {
    expect(() => chooseTitle("p134", [])).toThrow(/no svg/i);
    expect(() =>
      chooseTitle("p134", ["File:Vietnam road sign P134.png"]),
    ).toThrow(/no svg/i);
  });

  it("fails when two unsuffixed titles claim the same sign", () => {
    expect(() =>
      chooseTitle("p134", [PLAIN, "File:Vietnam road sign P.134.svg"]),
    ).toThrow(/ambiguous/i);
  });
});

describe("fileInfo", () => {
  it("returns the url and sha1 of an svg", () => {
    expect(fileInfo(response(SVG_INFO), PLAIN)).toEqual({
      url: SVG_INFO.url,
      sha1: SVG_INFO.sha1,
    });
  });

  it("rejects a mime that is not svg", () => {
    expect(() =>
      fileInfo(response({ ...SVG_INFO, mime: "image/png" }), PLAIN),
    ).toThrow(/image\/png/);
  });

  it("fails on a missing file, naming the title", () => {
    expect(() => fileInfo(response(null), PLAIN)).toThrow(PLAIN);
  });

  it("fails when the answer is about another title", () => {
    expect(() => fileInfo(response(SVG_INFO, OLD_2016), PLAIN)).toThrow(PLAIN);
  });

  it("rejects a download url outside upload.wikimedia.org", () => {
    expect(() =>
      fileInfo(
        response({ ...SVG_INFO, url: "https://example.org/P134.svg" }),
        PLAIN,
      ),
    ).toThrow(/example\.org/);
    expect(() =>
      fileInfo(
        response({ ...SVG_INFO, url: SVG_INFO.url.replace("https", "http") }),
        PLAIN,
      ),
    ).toThrow(/http:/);
  });

  it("rejects a response of the wrong shape", () => {
    expect(() => fileInfo({ error: { code: "badrequest" } }, PLAIN)).toThrow();
  });
});

describe("outName", () => {
  it("builds a kebab-case name from the title", () => {
    expect(outName("File:Vietnam road sign P127-50.svg")).toBe("p-127-50.svg");
    expect(outName("File:Vietnam road sign W208.svg")).toBe("w-208.svg");
    expect(outName("File:Vietnam road sign P131a.svg")).toBe("p-131a.svg");
    expect(outName(OLD_2019)).toBe("p-134.svg");
  });
});

describe("parseCodes", () => {
  const entry = {
    code: "P.102",
    name: "Cấm đi ngược chiều",
    file: "File:Vietnam road sign P102.svg",
    out: "p-102.svg",
  };

  it("accepts a list of entries", () => {
    expect(parseCodes([entry])).toEqual([entry]);
  });

  it("rejects an output name that differs from the built one", () => {
    expect(() => parseCodes([{ ...entry, out: "../p-102.svg" }])).toThrow(
      /P\.102/,
    );
  });

  it("rejects two entries writing the same file", () => {
    expect(() => parseCodes([entry, entry])).toThrow(/p-102\.svg/);
  });

  it("rejects an entry with a field missing", () => {
    expect(() => parseCodes([{ code: "P.102" }])).toThrow();
  });
});
