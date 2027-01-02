import { vi } from "vitest";

type Listener = () => void;

export type FakeEvent = {
  kind: "set" | "linear" | "exponential" | "target" | "cancel";
  at: number;
  value?: number;
  constant?: number;
};

export type FakeParam = {
  value: number;
  times: number[];
  events: FakeEvent[];
  setValueAtTime(value: number, at: number): void;
  linearRampToValueAtTime(value: number, at: number): void;
  exponentialRampToValueAtTime(value: number, at: number): void;
  setTargetAtTime(value: number, at: number, constant: number): void;
  cancelScheduledValues(at: number): void;
};

export type FakeNode = {
  kind: string;
  started: boolean;
  startedAt: number | null;
  stopped: boolean;
  stopAt: number | null;
  into: unknown[];
  gain: FakeParam;
  frequency: FakeParam;
  Q: FakeParam;
  threshold: FakeParam;
  knee: FakeParam;
  ratio: FakeParam;
  attack: FakeParam;
  release: FakeParam;
  type: string;
  buffer: unknown;
  loop: boolean;
  fftSize: number;
  connect(to: unknown): void;
  disconnect(): void;
  start(when?: number): void;
  stop(when?: number): void;
  addEventListener(name: string, listener: Listener): void;
  end(): void;
  getFloatTimeDomainData(samples: Float32Array): void;
};

export type FakeContext = {
  state: AudioContextState;
  currentTime: number;
  sampleRate: number;
  destination: object;
  nodes: FakeNode[];
  closes: number;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  createGain(): FakeNode;
  createOscillator(): FakeNode;
  createBufferSource(): FakeNode;
  createBiquadFilter(): FakeNode;
  createDynamicsCompressor(): FakeNode;
  createAnalyser(): FakeNode;
  createBuffer(
    channels: number,
    length: number,
  ): { getChannelData(): Float32Array };
};

export type FakeAudio = {
  contexts: FakeContext[];
  faults: { oscillator: boolean; everything: boolean };
  listeners(): number;
  press(): void;
  sources(): FakeNode[];
  restore(): void;
};

function target() {
  const heard = new Map<string, Set<Listener>>();
  return {
    heard,
    addEventListener(name: string, listener: Listener) {
      heard.set(name, (heard.get(name) ?? new Set()).add(listener));
    },
    removeEventListener(name: string, listener: Listener) {
      heard.get(name)?.delete(listener);
    },
  };
}

export function fakeAudio(): FakeAudio {
  const contexts: FakeContext[] = [];
  const faults = { oscillator: false, everything: false };
  const page = target();
  const doc = { ...target(), hidden: false };

  function guard(): void {
    if (faults.everything) throw new Error("the context is gone");
  }

  function param(value = 0): FakeParam {
    function note(event: FakeEvent): void {
      guard();
      if (event.value !== undefined) made.value = event.value;
      made.times.push(event.at);
      made.events.push(event);
    }
    const made: FakeParam = {
      value,
      times: [],
      events: [],
      setValueAtTime: (next, at) => note({ kind: "set", at, value: next }),
      linearRampToValueAtTime: (next, at) =>
        note({ kind: "linear", at, value: next }),
      exponentialRampToValueAtTime: (next, at) => {
        if (!(next > 0)) throw new RangeError("the target must be positive");
        note({ kind: "exponential", at, value: next });
      },
      setTargetAtTime: (next, at, constant) =>
        note({ kind: "target", at, value: next, constant }),
      cancelScheduledValues: (at) => note({ kind: "cancel", at }),
    };
    return made;
  }

  function node(kind: string): FakeNode {
    guard();
    const ended = new Set<Listener>();
    const made: FakeNode = {
      kind,
      started: false,
      startedAt: null,
      stopped: false,
      stopAt: null,
      into: [],
      gain: param(1),
      frequency: param(440),
      Q: param(1),
      threshold: param(-24),
      knee: param(30),
      ratio: param(12),
      attack: param(0.003),
      release: param(0.25),
      type: "",
      buffer: null,
      loop: false,
      fftSize: 2048,
      connect(to) {
        guard();
        made.into.push(to);
      },
      disconnect: guard,
      start(when) {
        guard();
        made.started = true;
        made.startedAt = when ?? null;
      },
      stop(when) {
        guard();
        if (when === undefined || made.stopAt !== null) made.stopped = true;
        made.stopAt = when ?? null;
      },
      addEventListener: (_name, listener) => void ended.add(listener),
      end() {
        for (const listener of ended) listener();
      },
      getFloatTimeDomainData: guard,
    };
    return made;
  }

  function context(): FakeContext {
    const made: FakeContext = {
      state: "suspended",
      currentTime: 0,
      sampleRate: 100,
      destination: {},
      nodes: [],
      closes: 0,
      resume() {
        made.state = "running";
        return Promise.resolve();
      },
      suspend() {
        made.state = "suspended";
        return Promise.resolve();
      },
      close() {
        made.closes += 1;
        made.state = "closed";
        return Promise.resolve();
      },
      createGain: () => keep(node("gain")),
      createOscillator() {
        if (faults.oscillator) throw new Error("no oscillator");
        return keep(node("oscillator"));
      },
      createBufferSource: () => keep(node("buffer")),
      createBiquadFilter: () => keep(node("filter")),
      createDynamicsCompressor: () => keep(node("compressor")),
      createAnalyser: () => keep(node("analyser")),
      createBuffer: (_channels, length) => {
        const samples = new Float32Array(length);
        return { getChannelData: () => samples };
      },
    };
    function keep(made_: FakeNode): FakeNode {
      made.nodes.push(made_);
      return made_;
    }
    contexts.push(made);
    return made;
  }

  vi.stubGlobal("window", page);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("AudioContext", function AudioContext() {
    return context();
  });

  return {
    contexts,
    faults,
    listeners: () =>
      [...page.heard.values(), ...doc.heard.values()].reduce(
        (sum, set) => sum + set.size,
        0,
      ),
    press() {
      for (const listener of [...(page.heard.get("keydown") ?? [])]) listener();
    },
    sources: () =>
      contexts.flatMap(({ nodes }) =>
        nodes.filter(({ kind }) => kind === "oscillator" || kind === "buffer"),
      ),
    restore: () => vi.unstubAllGlobals(),
  };
}
