import type { Replay } from "../commands";
import { readReplay } from "../replay";

import cleanEnd from "./test-town-clean.expected.json";
import clean from "./test-town-clean.json";
import recklessEnd from "./test-town-reckless.expected.json";
import reckless from "./test-town-reckless.json";

export type Sample = { name: string; replay: Replay; expected: string };

export const SAMPLES: Sample[] = [
  {
    name: "test-town-clean",
    replay: readReplay(clean),
    expected: JSON.stringify(cleanEnd),
  },
  {
    name: "test-town-reckless",
    replay: readReplay(reckless),
    expected: JSON.stringify(recklessEnd),
  },
];
