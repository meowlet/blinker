import { describe, expect, it } from "vitest";

import { DASH_M, dashes, GAP_M, pieces, without } from "./line-pattern";

describe("dashes", () => {
  it("draws whole dashes only, with the same margin at both ends", () => {
    const marks = dashes({ fromM: 10, toM: 40 });
    expect(marks).toHaveLength(3);
    for (const mark of marks) expect(mark.toM - mark.fromM).toBe(DASH_M);
    expect(marks[0]?.fromM).toBeCloseTo(10 + 4.5);
    expect(marks.at(-1)?.toM).toBeCloseTo(40 - 4.5);
    expect((marks[1]?.fromM ?? 0) - (marks[0]?.toM ?? 0)).toBeCloseTo(GAP_M);
  });

  it("draws nothing in a span too short for a dash and its gap", () => {
    expect(dashes({ fromM: 0, toM: DASH_M + GAP_M - 0.1 })).toEqual([]);
  });
});

describe("pieces", () => {
  it("splits a span where a solid range starts and ends", () => {
    expect(pieces({ fromM: 0, toM: 100 }, [{ fromM: 70, toM: 100 }])).toEqual([
      { fromM: 0, toM: 70, solid: false },
      { fromM: 70, toM: 100, solid: true },
    ]);
  });
});

describe("without", () => {
  it("removes the gaps from a span", () => {
    expect(without({ fromM: 0, toM: 100 }, [{ fromM: 40, toM: 50 }])).toEqual([
      { fromM: 0, toM: 40 },
      { fromM: 50, toM: 100 },
    ]);
  });

  it("returns the span when no gap touches it", () => {
    expect(without({ fromM: 0, toM: 100 }, [])).toEqual([
      { fromM: 0, toM: 100 },
    ]);
  });
});
