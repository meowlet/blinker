import { vi } from "vitest";

import type {
  FakeContext,
  FakeEvent,
  FakeNode,
  FakeParam,
  Listener,
} from "./testing-audio-fakes";

export type { FakeContext, FakeEvent, FakeNode, FakeParam };

export type FakeAudio = {
  contexts: FakeContext[];
  renders: FakeContext[];
  faults: {
    source: boolean;
    render: boolean;
    offline: boolean;
    stuck: boolean;
    everything: boolean;
  };
  listeners(): number;
  press(repeat?: boolean): void;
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
  const renders: FakeContext[] = [];
  const faults = {
    source: false,
    render: false,
    offline: false,
    stuck: false,
    everything: false,
  };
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
      playbackRate: param(1),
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
        made.stopped = true;
        made.stopAt = when ?? null;
      },
      addEventListener: (_name, listener) => void ended.add(listener),
      end() {
        for (const listener of ended) listener({ repeat: false });
      },
      getFloatTimeDomainData: guard,
    };
    return made;
  }

  function context(list: FakeContext[], frames = 0, rate = 100): FakeContext {
    const made: FakeContext = {
      state: "suspended",
      currentTime: 0,
      sampleRate: rate,
      destination: {},
      nodes: [],
      closes: 0,
      resumes: 0,
      length: frames,
      rendered: null,
      startRendering() {
        if (faults.render) return Promise.reject(new Error("no rendering"));
        made.rendered = { of: made };
        return Promise.resolve(made.rendered);
      },
      resume() {
        made.resumes += 1;
        if (faults.stuck) return new Promise(() => undefined);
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
      createOscillator: () => keep(node("oscillator")),
      createBufferSource() {
        if (faults.source) throw new Error("no source");
        return keep(node("buffer"));
      },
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
    list.push(made);
    return made;
  }

  vi.stubGlobal("window", page);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("AudioContext", function AudioContext() {
    return context(contexts);
  });
  vi.stubGlobal(
    "OfflineAudioContext",
    function OfflineAudioContext(
      _channels: number,
      length: number,
      rate: number,
    ) {
      if (faults.offline) throw new Error("no offline context");
      return context(renders, length, rate);
    },
  );

  return {
    contexts,
    renders,
    faults,
    listeners: () =>
      [...page.heard.values(), ...doc.heard.values()].reduce(
        (sum, set) => sum + set.size,
        0,
      ),
    press(repeat = false) {
      for (const listener of [...(page.heard.get("keydown") ?? [])])
        listener({ repeat });
    },
    sources: () =>
      contexts.flatMap(({ nodes }) =>
        nodes.filter(({ kind }) => kind === "oscillator" || kind === "buffer"),
      ),
    restore: () => vi.unstubAllGlobals(),
  };
}
