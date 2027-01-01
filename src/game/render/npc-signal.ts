import { connectorAhead } from "@/game/sim/exits";
import {
  connectorOf,
  junctionOf,
  segmentOf,
  type Level,
  type Turn,
} from "@/game/sim/level";
import type { Car, RunState } from "@/game/sim/run-state";
import { SIGNAL_AHEAD_M } from "@/game/sim/tuning";

import { lengthM, posToM } from "./road-shapes";

export { SIGNAL_AHEAD_M };

type Npc = RunState["npcs"][number];

const SIDE: Record<Turn, Car["signal"]> = {
  left: "left",
  uturn: "left",
  straight: "off",
  right: "right",
};

export function npcSignal(
  level: Level,
  npc: Pick<Npc, "place" | "spawn" | "exitIndex">,
): Car["signal"] {
  const { place } = npc;
  if (place.kind === "connector")
    return SIDE[
      connectorOf(junctionOf(level, place.junctionId), place.id).turn
    ];
  const segment = segmentOf(level, place.id);
  if (lengthM(segment) - posToM(segment, place.pos) > SIGNAL_AHEAD_M)
    return "off";
  const exit = level.traffic[npc.spawn]?.exits[npc.exitIndex] ?? null;
  const ahead = connectorAhead(level, place.id, place.lane, exit);
  return ahead ? SIDE[ahead.connector.turn] : "off";
}
