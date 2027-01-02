export type Listener = (event: { repeat: boolean }) => void;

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
  playbackRate: FakeParam;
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
  resumes: number;
  length: number;
  rendered: object | null;
  startRendering(): Promise<object>;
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
