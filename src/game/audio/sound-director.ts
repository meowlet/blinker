import type { Hud } from "@/game/hud";
import type { RunState } from "@/game/sim/run-state";
import type { RunResult } from "@/game/sim/score";

import {
  CUE_GAP_TICKS,
  CUE_PRIORITY,
  DUCK_MS,
  FRAME_CUE_LIMIT,
  type BedLevels,
  type Cue,
  type CueId,
  type SoundOutput,
} from "./cues";
import {
  bedLevels,
  endCues,
  tickCues,
  turnCues,
  type SoundView,
} from "./sound-cues";

export type SoundDirector = {
  tick(prev: SoundView, next: SoundView): void;
  hud(prev: Hud | null, next: Hud): void;
  frame(state: RunState): void;
  ended(result: RunResult): void;
  setPaused(paused: boolean, byPlayer: boolean): void;
  restarted(): void;
  setMuted(muted: boolean): void;
  destroy(): void;
};

export const BED_STEP = 0.02;
const SILENT: BedLevels = { road: 0, brake: 0 };

function isClick(id: CueId): boolean {
  return id === "signalTick" || id === "signalTock";
}

function moved(from: number, to: number): boolean {
  return Math.abs(to - from) >= BED_STEP || (to === 0 && from !== 0);
}

export function createSoundDirector(output: SoundOutput): SoundDirector {
  const pending = new Map<CueId, Cue>();
  const lastAt = new Map<CueId, number>();
  let now = 0;
  let muted = false;
  let destroyed = false;
  let turnKnown = false;
  let restarting = false;
  let beds = SILENT;

  function queue(cues: readonly Cue[]): void {
    for (const cue of cues) if (!pending.has(cue.id)) pending.set(cue.id, cue);
  }

  function inGap(id: CueId): boolean {
    const gap = CUE_GAP_TICKS[id];
    const last = lastAt.get(id);
    return gap !== undefined && last !== undefined && now - last < gap;
  }

  function play(cue: Cue): void {
    if (muted) return;
    output.play(cue);
    if (cue.id === "fineLarge") output.duck(DUCK_MS);
  }

  function flush(): void {
    if (pending.has("laneBarred")) pending.delete("laneStart");
    const due = [...pending.values()].filter(({ id }) => !inGap(id));
    pending.clear();
    const ranked = due
      .filter(({ id }) => !isClick(id))
      .toSorted((a, b) => CUE_PRIORITY[a.id] - CUE_PRIORITY[b.id])
      .slice(0, FRAME_CUE_LIMIT);
    for (const cue of [...ranked, ...due.filter(({ id }) => isClick(id))]) {
      lastAt.set(cue.id, now);
      play(cue);
    }
  }

  function sendBeds(levels: BedLevels): void {
    if (!moved(beds.road, levels.road) && !moved(beds.brake, levels.brake))
      return;
    beds = levels;
    output.setBeds(levels);
  }

  return {
    tick(prev, next) {
      now = next.state.tick;
      const cues = tickCues(prev, next);
      queue(restarting ? cues.filter(({ id }) => id !== "laneBarred") : cues);
      restarting = false;
    },
    hud(prev, next) {
      if (turnKnown && prev !== null) queue(turnCues(prev.turn, next.turn));
      turnKnown = true;
    },
    frame(state) {
      if (destroyed) return;
      flush();
      sendBeds(bedLevels(state));
    },
    ended(result) {
      if (destroyed || result.status === "running") return;
      if (result.status !== "delivered") {
        pending.clear();
        output.stopAll();
      }
      sendBeds(SILENT);
      for (const cue of endCues(result)) play(cue);
    },
    setPaused(paused, byPlayer) {
      if (destroyed) return;
      output.setWorldHeld(paused);
      if (byPlayer) play({ id: paused ? "uiPause" : "uiResume", delayMs: 0 });
    },
    restarted() {
      if (destroyed) return;
      output.stopAll();
      pending.clear();
      lastAt.clear();
      now = 0;
      turnKnown = false;
      restarting = true;
      sendBeds(SILENT);
      play({ id: "uiRestart", delayMs: 0 });
    },
    setMuted(next) {
      if (destroyed || muted === next) return;
      muted = next;
      output.setMuted(next);
      if (next) pending.clear();
      else play({ id: "uiResume", delayMs: 0 });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      pending.clear();
      output.destroy();
    },
  };
}
