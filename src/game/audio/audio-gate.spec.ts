import { describe, expect, it } from "vitest";

import { createAudioGate, type GatePort } from "./audio-gate";
import type { SoundStatus } from "./cues";

type Fake = GatePort & {
  state: AudioContextState;
  calls: string[];
  resumes: "run" | "stay" | "reject";
};

function fake(resumes: Fake["resumes"] = "run"): Fake {
  const port: Fake = {
    state: "suspended",
    calls: [],
    resumes,
    resume() {
      port.calls.push("resume");
      if (port.resumes === "reject") return Promise.reject(new Error("no"));
      if (port.resumes === "run") port.state = "running";
      return Promise.resolve();
    },
    suspend() {
      port.calls.push("suspend");
      port.state = "suspended";
      return Promise.resolve();
    },
    close() {
      port.calls.push("close");
      port.state = "closed";
      return Promise.resolve();
    },
  };
  return port;
}

function rig(ports: Fake[] | (() => Fake)) {
  const made: Fake[] = [];
  const statuses: SoundStatus[] = [];
  const gate = createAudioGate(
    () => {
      const port = typeof ports === "function" ? ports() : ports[made.length];
      if (!port) throw new Error("no more contexts");
      made.push(port);
      return port;
    },
    (status) => statuses.push(status),
  );
  return { gate, made, statuses };
}

function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("the audio gate", () => {
  it("makes no context before a gesture", () => {
    const { gate, made, statuses } = rig([fake()]);
    gate.setHidden(true);
    gate.setHidden(false);
    expect(made).toEqual([]);
    expect(gate.context()).toBeNull();
    expect(statuses).toEqual([]);
  });

  it("one gesture makes one context and reports on once it runs", async () => {
    const port = fake();
    const { gate, made, statuses } = rig([port]);
    gate.gesture();
    expect(statuses).toEqual([]);
    await settled();
    expect(statuses).toEqual(["on"]);
    gate.gesture();
    gate.gesture();
    await settled();
    expect(made).toEqual([port]);
    expect(gate.context()).toBe(port);
    expect(statuses).toEqual(["on"]);
    expect(port.calls).toEqual(["resume"]);
  });

  it("a gesture that leaves it suspended stays locked and the next one resumes", async () => {
    const port = fake("stay");
    const { gate, made, statuses } = rig([port]);
    gate.gesture();
    await settled();
    expect(statuses).toEqual([]);
    port.resumes = "run";
    gate.gesture();
    await settled();
    expect(statuses).toEqual(["on"]);
    expect(made).toHaveLength(1);
    expect(port.calls).toEqual(["resume", "resume"]);
  });

  it("a throwing constructor reports failed and later gestures do nothing", async () => {
    let tries = 0;
    const { gate, statuses } = rig(() => {
      tries++;
      throw new Error("no audio here");
    });
    gate.gesture();
    gate.gesture();
    gate.setHidden(false);
    await settled();
    expect(statuses).toEqual(["failed"]);
    expect(tries).toBe(1);
    expect(gate.context()).toBeNull();
  });

  it("a rejected resume reports failed", async () => {
    const port = fake("reject");
    const { gate, statuses } = rig([port]);
    gate.gesture();
    await settled();
    expect(statuses).toEqual(["failed"]);
    port.resumes = "run";
    gate.gesture();
    await settled();
    expect(statuses).toEqual(["failed"]);
    expect(port.calls).toEqual(["resume"]);
  });

  it("hidden suspends, shown resumes", async () => {
    const port = fake();
    const { gate, statuses } = rig([port]);
    gate.gesture();
    await settled();
    gate.setHidden(true);
    expect(port.state).toBe("suspended");
    gate.setHidden(false);
    await settled();
    expect(port.state).toBe("running");
    expect(port.calls).toEqual(["resume", "suspend", "resume"]);
    expect(statuses).toEqual(["on"]);
  });

  it("destroy closes once and later gestures make nothing", async () => {
    const port = fake();
    const { gate, made, statuses } = rig([port, fake()]);
    gate.gesture();
    await settled();
    gate.destroy();
    gate.destroy();
    gate.gesture();
    gate.setHidden(true);
    await settled();
    expect(port.calls).toEqual(["resume", "close"]);
    expect(made).toHaveLength(1);
    expect(gate.context()).toBeNull();
    expect(statuses).toEqual(["on"]);
  });

  it("destroy before any gesture closes nothing and reports nothing late", async () => {
    const port = fake();
    const { gate, made, statuses } = rig([port]);
    gate.destroy();
    gate.gesture();
    await settled();
    expect(made).toEqual([]);
    expect(statuses).toEqual([]);
  });

  it("a resume that lands after destroy is not reported", async () => {
    const port = fake();
    const { gate, statuses } = rig([port]);
    gate.gesture();
    gate.destroy();
    await settled();
    expect(statuses).toEqual([]);
    expect(port.calls).toEqual(["resume", "close"]);
  });

  it("a resume that fails after destroy is not reported", async () => {
    const port = fake("reject");
    const { gate, statuses } = rig([port]);
    gate.gesture();
    gate.destroy();
    await settled();
    expect(statuses).toEqual([]);
  });

  it("a resume that lands while the context is still closing is not reported", async () => {
    const port = fake();
    port.close = () => Promise.resolve();
    const { gate, statuses } = rig([port]);
    gate.gesture();
    gate.destroy();
    await settled();
    expect(port.state).toBe("running");
    expect(statuses).toEqual([]);
  });

  it("mount, destroy, mount leaves one open context after a gesture", async () => {
    const ports = [fake(), fake()];
    const first = rig(() => ports[0] ?? fake());
    first.gate.destroy();
    const second = rig(() => ports[1] ?? fake());
    second.gate.gesture();
    first.gate.gesture();
    await settled();
    const open = ports.filter((port) => port.calls.includes("resume"));
    expect(open).toEqual([ports[1]]);
    expect(ports[1]?.state).toBe("running");
    expect(first.made).toEqual([]);
    expect(second.statuses).toEqual(["on"]);
  });
});
