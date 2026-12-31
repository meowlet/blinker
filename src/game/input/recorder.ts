import { COMMANDS, type Command, type InputEvent } from "@/game/sim/commands";

import { KEYMAP } from "./keymap";

type Pending = Pick<InputEvent, "command" | "kind">;

export type Recorder = {
  keyDown(code: string): void;
  keyUp(code: string): void;
  releaseAll(): void;
  drain(tick: number): InputEvent[];
  recorded(): readonly InputEvent[];
};

function commandOf(code: string): Command | undefined {
  return Object.hasOwn(KEYMAP, code) ? KEYMAP[code] : undefined;
}

export function createRecorder(): Recorder {
  const down = new Set<string>();
  const events: InputEvent[] = [];
  let pending: Pending[] = [];

  function isHeld(command: Command): boolean {
    for (const code of down) if (KEYMAP[code] === command) return true;
    return false;
  }

  return {
    keyDown(code) {
      const command = commandOf(code);
      if (command === undefined || down.has(code)) return;
      const held = isHeld(command);
      down.add(code);
      if (!held) pending.push({ command, kind: "press" });
    },
    keyUp(code) {
      const command = commandOf(code);
      if (command === undefined || !down.delete(code)) return;
      if (!isHeld(command)) pending.push({ command, kind: "release" });
    },
    releaseAll() {
      for (const command of COMMANDS)
        if (isHeld(command)) pending.push({ command, kind: "release" });
      down.clear();
    },
    drain(tick) {
      const drained = pending.map((event) => ({ tick, ...event }));
      pending = [];
      events.push(...drained);
      return drained;
    },
    recorded() {
      return events;
    },
  };
}
