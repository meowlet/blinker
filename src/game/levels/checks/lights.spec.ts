import { describe, expect, it } from "vitest";

import type { Level, LightPhase } from "@/game/sim/level";
import { PENALTY_SECONDS } from "@/game/sim/tuning";
import { seconds } from "@/game/sim/units";

import { validateLevel } from "../schema";
import { broken, pick } from "./testing";

const phases = (level: Level): LightPhase[] =>
  pick(level.junctions, 0).lights?.phases ?? [];

describe("validateLevel lights", () => {
  it("reports arms of one junction with different cycle lengths", () => {
    const level = broken((draft) => {
      pick(phases(draft), 1).red -= 60;
    });
    expect(validateLevel(level)).toEqual([
      "junction 0: its light cycles differ in length",
    ]);
  });

  it("reports a green that is not positive and a negative yellow or red", () => {
    const noGreen = broken((draft) => {
      const phase = pick(phases(draft), 0);
      phase.yellow += phase.green;
      phase.green = 0;
    });
    expect(validateLevel(noGreen)).toEqual([
      "junction 0: the light for segment 0 needs a green longer than 0 and no negative time",
    ]);
    const negative = broken((draft) => {
      const phase = pick(phases(draft), 2);
      phase.green += 240;
      phase.yellow = -60;
    });
    expect(validateLevel(negative)).toEqual([
      "junction 0: the light for segment 5 needs a green longer than 0 and no negative time",
    ]);
  });

  it("reports a negative red", () => {
    const level = broken((draft) => {
      const phase = pick(phases(draft), 0);
      phase.green += phase.red + 60;
      phase.red = -60;
    });
    expect(validateLevel(level)).toEqual([
      "junction 0: the light for segment 0 needs a green longer than 0 and no negative time",
    ]);
  });

  it("reports a yellow too short for a driver who cannot stop to cross in", () => {
    const short = (yellow: number): Level =>
      broken((draft) => {
        for (const phase of phases(draft)) {
          phase.green += phase.yellow - yellow;
          phase.yellow = yellow;
        }
      });
    expect(validateLevel(short(171))).toEqual([]);
    expect(validateLevel(short(170))).toEqual(
      [0, 3, 5, 7].map(
        (id) =>
          `junction 0: yellow for segment ${id} lasts 170 ticks, a driver too close to stop needs 171 to cross`,
      ),
    );
    expect(validateLevel({ ...short(166), grip: 700 })).toHaveLength(4);
  });

  it("reports a cycle no shorter than the red light penalty, to the tick", () => {
    const longer = (ticks: number): Level =>
      broken((draft) => {
        for (const phase of phases(draft)) phase.red += ticks;
      });
    const cycle = seconds(22);
    const penalty = seconds(PENALTY_SECONDS.RED_LIGHT);
    expect(PENALTY_SECONDS.RED_LIGHT).toBe(30);
    expect(validateLevel(longer(penalty - cycle - 1))).toEqual([]);
    expect(validateLevel(longer(penalty - cycle))).toEqual([
      "junction 0: its lights come round in 1800 ticks, running a red or a yellow (30 s) must cost more than waiting one round",
    ]);
  });

  it("reports two phases for one segment", () => {
    const level = broken((draft) => {
      phases(draft).push({ ...pick(phases(draft), 0) });
    });
    expect(validateLevel(level)).toEqual([
      "junction 0: segment 0 has more than one light phase",
    ]);
  });

  it("reports an incoming segment of a lit junction without a phase", () => {
    const level = broken((draft) => {
      phases(draft).splice(3, 1);
    });
    expect(validateLevel(level)).toEqual([
      "junction 0: segment 7 has no light phase",
    ]);
  });

  it("reports conflicting arms of different groups that are not red together", () => {
    const early = broken((draft) => {
      pick(phases(draft), 1).offset = 600;
      pick(phases(draft), 3).offset = 600;
    });
    expect(validateLevel(early)).toEqual([
      "junction 0: segments 0 and 3 conflict and are both not red at tick 600",
      "junction 0: segments 0 and 7 conflict and are both not red at tick 600",
      "junction 0: segments 3 and 5 conflict and are both not red at tick 600",
      "junction 0: segments 5 and 7 conflict and are both not red at tick 600",
    ]);
    const lastTick = broken((draft) => {
      pick(phases(draft), 1).offset = 661;
      pick(phases(draft), 3).offset = 661;
    });
    expect(validateLevel(lastTick)).toEqual([
      "junction 0: segments 0 and 3 conflict and are both not red at tick 0",
      "junction 0: segments 0 and 7 conflict and are both not red at tick 0",
      "junction 0: segments 3 and 5 conflict and are both not red at tick 0",
      "junction 0: segments 5 and 7 conflict and are both not red at tick 0",
    ]);
  });

  it("reports perpendicular arms that share an offset", () => {
    const level = broken((draft) => {
      for (const phase of phases(draft)) phase.offset = 0;
    });
    expect(validateLevel(level)).toEqual([
      "junction 0: segments 0 and 3 conflict and are both not red at tick 0",
      "junction 0: segments 0 and 7 conflict and are both not red at tick 0",
      "junction 0: segments 3 and 5 conflict and are both not red at tick 0",
      "junction 0: segments 5 and 7 conflict and are both not red at tick 0",
    ]);
  });

  it("lets opposite arms overlap when their offsets differ", () => {
    const level = broken((draft) => {
      for (const phase of phases(draft)) phase.red += 120;
      pick(phases(draft), 2).offset = 60;
      pick(phases(draft), 1).offset = 720;
      pick(phases(draft), 3).offset = 720;
    });
    expect(phases(level).map((phase) => phase.offset)).toEqual([
      0, 720, 60, 720,
    ]);
    expect(validateLevel(level)).toEqual([]);
  });

  it("lets the arms of one group be green together", () => {
    const level = broken(() => {});
    const connectors = pick(level.junctions, 0).connectors;
    expect(
      connectors.some(
        (a) =>
          a.from === 0 &&
          a.conflicts.some((id) => pick(connectors, id).from === 5),
      ),
    ).toBe(true);
    const together = phases(level).filter((phase) => phase.offset === 0);
    expect(together.map((phase) => phase.segmentId)).toEqual([0, 5]);
    expect(validateLevel(level)).toEqual([]);
  });
});
