"use client";

import { useEffect, useRef, useState } from "react";

import {
  CUE_IDS,
  type BedLevels,
  type CueId,
  type SoundStatus,
} from "@/game/audio/cues";
import { RECIPES, SAMPLE_CUES, recipeMs } from "@/game/audio/sound-recipes";
import { createWebAudioOutput } from "@/game/audio/web-audio-output";

import {
  LIMITED,
  measureSounds,
  type BedName,
  type LimitedName,
  type Measured,
  type Measures,
} from "./measure-sounds";

const SIGNAL_FLOOR = 0.001;
const SETTLE_MS = 500;
const DUCK_MS = 600;
const BED_NAMES: readonly BedName[] = ["road", "brake"];
const LIMITED_NAMES: readonly LimitedName[] = ["one", "stack"];
const STATUS_TEXT: Record<SoundStatus, string> = {
  locked: "Tiếng: bấm phím bất kỳ để bật",
  on: "Tiếng bật",
  failed: "Không có tiếng",
};

type Output = ReturnType<typeof createWebAudioOutput>;

function Numbers({ of }: { of: Measured | undefined }) {
  return (
    <>
      <td>{of ? of.peak.toFixed(3) : "…"}</td>
      <td>{of ? of.rms.toFixed(3) : "…"}</td>
      <td>{of ? of.ms : "…"}</td>
    </>
  );
}

function dataOf(of: Measured | undefined) {
  return {
    "data-peak": of?.peak.toFixed(4),
    "data-rms": of?.rms.toFixed(4),
    "data-ms": of?.ms,
  };
}

export function SoundBoard() {
  const output = useRef<Output | null>(null);
  const timers = useRef(new Set<number>());
  const [status, setStatus] = useState<SoundStatus>("locked");
  const [muted, setMuted] = useState(false);
  const [held, setHeld] = useState(false);
  const [signal, setSignal] = useState(false);
  const [heard, setHeard] = useState(0);
  const [started, setStarted] = useState(0);
  const [finished, setFinished] = useState(0);
  const [beds, setBeds] = useState<BedLevels>({ road: 0, brake: 0 });
  const [measures, setMeasures] = useState<Measures | null>(null);
  const [unmeasured, setUnmeasured] = useState(false);

  useEffect(() => {
    const made = createWebAudioOutput(setStatus);
    const pending = timers.current;
    output.current = made;
    let frame = requestAnimationFrame(function poll() {
      const level = made.level();
      if (level > SIGNAL_FLOOR) setSignal(true);
      setHeard((peak) => Math.max(peak, level));
      frame = requestAnimationFrame(poll);
    });
    return () => {
      cancelAnimationFrame(frame);
      for (const timer of pending) window.clearTimeout(timer);
      pending.clear();
      output.current = null;
      made.destroy();
    };
  }, []);

  useEffect(() => {
    let live = true;
    void measureSounds().then(
      (next) => {
        if (live) setMeasures(next);
      },
      () => {
        if (live) setUnmeasured(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  function after(ms: number, done: () => void): void {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      done();
    }, ms);
    timers.current.add(timer);
  }

  function listen(id: CueId): void {
    setSignal(false);
    setHeard(0);
    setStarted((count) => count + 1);
    output.current?.play({ id, delayMs: 0 });
    after(recipeMs(RECIPES[id]) + SETTLE_MS, () =>
      setFinished((count) => count + 1),
    );
  }

  function toggleMuted(): void {
    output.current?.setMuted(!muted);
    setMuted(!muted);
  }

  function toggleHeld(): void {
    output.current?.setWorldHeld(!held);
    setHeld(!held);
  }

  function setBed(name: BedName, level: number): void {
    const next = { ...beds, [name]: level };
    output.current?.setBeds(next);
    setBeds(next);
    setSignal(false);
  }

  return (
    <main className="parity">
      <h1>Bảng nghe thử</h1>
      <p>
        Trình duyệt chỉ cho phát tiếng sau một phím bấm hoặc cú bấm chuột. Lần
        bấm đầu tiên mở tiếng; tiếng của chính lần bấm đó kêu hay không là tuỳ
        trình duyệt (bấm chuột vào nút Nghe: Chrome kêu, Firefox chưa). Ba cột
        số đo là của từng tiếng khi dựng ngoài loa ở 44,1 kHz (đỉnh, RMS, độ dài
        tới lúc còn nghe được).
      </p>
      <p>
        <strong data-testid="sound-status" data-sound={status}>
          {STATUS_TEXT[status]}
        </strong>
        {" · Tín hiệu sau bus master: "}
        <output data-testid="signal">{signal ? "có" : "không"}</output>
        {" · đỉnh từ lần bấm nghe gần nhất: "}
        <output data-testid="heard" data-peak={heard.toFixed(4)}>
          {heard.toFixed(3)}
        </output>
        {" · "}
        <span data-testid="plays" data-finished={finished}>
          đã bấm nghe {started}, đã xong {finished}
        </span>
      </p>
      <p>
        <button type="button" aria-pressed={muted} onClick={toggleMuted}>
          Tắt tiếng
        </button>{" "}
        <button type="button" aria-pressed={held} onClick={toggleHeld}>
          Giữ bus world (tạm dừng)
        </button>{" "}
        <button type="button" onClick={() => output.current?.duck(DUCK_MS)}>
          Ép nền {DUCK_MS} ms
        </button>{" "}
        <button type="button" onClick={() => output.current?.stopAll()}>
          Dừng mọi tiếng
        </button>
      </p>
      {unmeasured ? <p role="alert">Không đo được các tiếng.</p> : null}
      <table>
        <thead>
          <tr>
            <th scope="col">Tiếng</th>
            <th scope="col">Loại</th>
            <th scope="col">Đỉnh</th>
            <th scope="col">RMS</th>
            <th scope="col">ms</th>
            <th scope="col">Nghe</th>
          </tr>
        </thead>
        <tbody>
          {CUE_IDS.map((id) => (
            <tr key={id} data-cue={id} {...dataOf(measures?.cues[id])}>
              <th scope="row">{id}</th>
              <td>{SAMPLE_CUES.includes(id) ? "mẫu" : "tạm (bíp chung)"}</td>
              <Numbers of={measures?.cues[id]} />
              <td>
                <button
                  type="button"
                  aria-label={`Nghe ${id}`}
                  onClick={() => listen(id)}
                >
                  Nghe
                </button>
              </td>
            </tr>
          ))}
          {BED_NAMES.map((name) => (
            <tr key={name} data-bed={name} {...dataOf(measures?.beds[name])}>
              <th scope="row">
                <label htmlFor={`bed-${name}`}>nền {name}</label>
              </th>
              <td>{name === "road" ? "mẫu" : "tạm"}</td>
              <Numbers of={measures?.beds[name]} />
              <td>
                <input
                  id={`bed-${name}`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={beds[name]}
                  onChange={(event) =>
                    setBed(name, event.currentTarget.valueAsNumber)
                  }
                />{" "}
                {Math.round(beds[name] * 100)}%
              </td>
            </tr>
          ))}
          {LIMITED_NAMES.map((name) => (
            <tr
              key={name}
              data-limited={name}
              {...dataOf(measures?.limited[name])}
            >
              <th scope="row">{LIMITED[name]} × fineLarge cùng lúc</th>
              <td>sau master và bộ chặn đỉnh</td>
              <Numbers of={measures?.limited[name]} />
              <td>—</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
