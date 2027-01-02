import { COMMANDS, type Command, type InputEvent } from "@/game/sim/commands";

import { KEYMAP } from "./keymap";

type Pending = Pick<InputEvent, "command" | "kind">;

export type Recorder = {
  keyDown(code: string): void;
  keyUp(code: string): void;
  releaseAll(): void;
  reset(): void;
  drain(tick: number): readonly InputEvent[];
  recorded(): readonly InputEvent[];
};

function commandOf(code: string): Command | undefined {
  return Object.hasOwn(KEYMAP, code) ? KEYMAP[code] : undefined;
}

export function createRecorder(): Recorder {
  const down = new Set<Command>();
  let events: InputEvent[] = [];
  let pending: Pending[] = [];

  function queueHeld(kind: InputEvent["kind"]): void {
    for (const command of COMMANDS)
      if (down.has(command)) pending.push({ command, kind });
  }

  return {
    keyDown(code) {
      const command = commandOf(code);
      if (command === undefined || down.has(command)) return;
      down.add(command);
      pending.push({ command, kind: "press" });
    },
    keyUp(code) {
      const command = commandOf(code);
      if (command === undefined || !down.delete(command)) return;
      pending.push({ command, kind: "release" });
    },
    releaseAll() {
      queueHeld("release");
      down.clear();
    },
    reset() {
      events = [];
      pending = [];
      queueHeld("press");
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
