import { beforeAll, describe, expect, it } from "vitest";

import type { Level } from "@/game/sim/level";
import { LAWFUL } from "@/game/sim/testing-pilot";

import { loadLevel } from "./index";
import {
  judged,
  LIGHT_FINES,
  lightsFrom,
  lightStarts,
  RUNNER,
  type Judged,
} from "./testing-lights";

type Row = { startS: number; run: Judged; kept: Judged | null };

export function describeLightRunner(
  world: "with traffic" | "without traffic",
  finedAtLeast: number,
): void {
  const starts = lightStarts(loadLevel("test-town"));
  const inWorld = (level: Level): Level =>
    world === "with traffic" ? level : { ...level, traffic: [] };

  describe(`the light of the test town, started at every half second of its round, ${world}`, () => {
    const rows: Row[] = [];

    beforeAll(() => {
      for (const startS of starts) {
        const level = inWorld(lightsFrom(startS));
        const run = judged(level, RUNNER);
        const compared = world === "without traffic" || run.codes.length > 0;
        rows.push({
          startS,
          run,
          kept: compared ? judged(level, LAWFUL) : null,
        });
      }
    }, 240_000);

    const fined = () => rows.filter((row) => row.run.codes.length > 0);

    it("brings the driver who runs it to the goal", () => {
      expect(rows).toHaveLength(starts.length);
      expect(rows.filter(({ run }) => run.status !== "delivered")).toEqual([]);
    });

    it("never fines a driver who keeps the rules", () => {
      const lawful = rows.flatMap(({ kept }) => (kept ? [kept] : []));
      expect(lawful.filter((run) => run.status !== "delivered")).toEqual([]);
      expect(lawful.filter((run) => run.codes.length > 0)).toEqual([]);
    });

    it("fines a driver who runs it for the light alone, and never lets that driver gain", () => {
      const other = rows.filter((row) =>
        row.run.codes.some((code) => !LIGHT_FINES.includes(code)),
      );
      const gained = fined().filter(
        (row) => row.kept === null || row.run.ms <= row.kept.ms,
      );
      expect(other).toEqual([]);
      expect(gained).toEqual([]);
    });

    it(`fines the runner at ${finedAtLeast} or more of those starts`, () => {
      expect(fined().length).toBeGreaterThanOrEqual(finedAtLeast);
    });
  });
}
