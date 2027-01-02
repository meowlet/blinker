import type { SoundStatus } from "./cues";

export type GatePort = {
  readonly state: AudioContextState;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
};

export type AudioGate<C extends GatePort> = {
  context(): C | null;
  gesture(): void;
  setHidden(hidden: boolean): void;
  destroy(): void;
};

function quiet(): void {}

export function createAudioGate<C extends GatePort>(
  make: () => C,
  onStatus: (status: SoundStatus) => void,
): AudioGate<C> {
  let port: C | null = null;
  let status: SoundStatus = "locked";
  let closed = false;

  function report(next: SoundStatus): void {
    if (closed || status === next || status === "failed") return;
    status = next;
    onStatus(next);
  }

  function wake(target: C): void {
    try {
      target.resume().then(
        () => {
          if (target.state === "running") report("on");
        },
        () => report("failed"),
      );
    } catch {
      report("failed");
    }
  }

  return {
    context: () => port,
    gesture() {
      if (closed || status === "failed") return;
      if (port === null) {
        try {
          port = make();
        } catch {
          report("failed");
          return;
        }
      }
      if (port.state === "running") report("on");
      else wake(port);
    },
    setHidden(hidden) {
      if (closed || port === null || status === "failed") return;
      if (!hidden) wake(port);
      else
        try {
          port.suspend().catch(quiet);
        } catch {
          report("failed");
        }
    },
    destroy() {
      if (closed) return;
      closed = true;
      const open = port;
      port = null;
      try {
        open?.close().catch(quiet);
      } catch {
        return;
      }
    },
  };
}
