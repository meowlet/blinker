"use client";

import { useEffect, useState, type FormEvent } from "react";

import type { Level } from "@/game/sim/level";
import type { RunState } from "@/game/sim/run-state";

const MAX_TEXT = 2_000_000;

type Outcome = { state: string; summary: string };
type Checked = Outcome & { name: string; matches: boolean };
type Pasted = { outcome: Outcome } | { refusal: string } | null;

type Tools = {
  level: Level;
  run: (value: unknown) => RunState;
  describe: (end: RunState) => string;
};

let tools: Promise<Tools> | null = null;

function loadTools(): Promise<Tools> {
  tools ??= Promise.all([
    import("@/game/levels"),
    import("@/game/sim/replay"),
    import("@/game/sim/score"),
  ]).then(([{ loadLevel }, { readReplay, runReplay }, { scoreRun }]) => {
    const level = loadLevel("test-town");
    return {
      level,
      run: (value) => runReplay(level, readReplay(value)),
      describe: (end) => {
        const { status, ticks, totalMs, stars } = scoreRun(level, end);
        return `${status} · ${ticks} bước · ${end.penalties.length} lỗi · tổng ${totalMs} ms · ${stars} sao`;
      },
    };
  });
  return tools;
}

async function checkSamples(): Promise<Checked[]> {
  const [{ run, describe }, { SAMPLES }] = await Promise.all([
    loadTools(),
    import("@/game/sim/replays"),
  ]);
  return SAMPLES.map(({ name, replay, expected }) => {
    const end = run(replay);
    const state = JSON.stringify(end);
    return { name, state, summary: describe(end), matches: state === expected };
  });
}

async function runPasted(text: string): Promise<Pasted> {
  if (text.length > MAX_TEXT) return { refusal: "replay quá dài" };
  try {
    const { run, describe } = await loadTools();
    const value: unknown = JSON.parse(text);
    const end = run(value);
    return { outcome: { state: JSON.stringify(end), summary: describe(end) } };
  } catch (error) {
    return { refusal: error instanceof Error ? error.message : "lỗi lạ" };
  }
}

export function ParityCheck() {
  const [checked, setChecked] = useState<Checked[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pasted, setPasted] = useState<Pasted>(null);

  useEffect(() => {
    let live = true;
    void checkSamples().then(
      (next) => {
        if (live) setChecked(next);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const text = new FormData(event.currentTarget).get("replay");
    if (typeof text !== "string") return;
    void runPasted(text).then(setPasted);
  }

  return (
    <main className="parity">
      <h1>Kiểm tra chéo engine</h1>
      <p>
        Trình duyệt này chạy lại các replay mẫu và so trạng thái cuối với kết
        quả đã lưu từ Node.
      </p>
      {failed ? <p role="alert">Không chạy được replay mẫu.</p> : null}
      {checked === null && !failed ? <p>Đang chạy…</p> : null}
      {checked?.map(({ name, state, summary, matches }) => (
        <section key={name} data-replay={name}>
          <h2>{name}</h2>
          <p>
            <strong data-testid="verdict" data-match={matches}>
              {matches ? "Khớp với Node" : "Lệch với Node"}
            </strong>
            {" · "}
            <span data-testid="summary">{summary}</span>
          </p>
          <pre data-testid="final-state">{state}</pre>
        </section>
      ))}
      <form onSubmit={submit}>
        <h2>Chạy một replay khác</h2>
        <label htmlFor="parity-replay">Replay (JSON)</label>
        <textarea
          id="parity-replay"
          name="replay"
          rows={6}
          spellCheck={false}
          maxLength={MAX_TEXT}
        />
        <button type="submit">Chạy replay</button>
      </form>
      {pasted && "refusal" in pasted ? (
        <p role="alert">Không chạy được: {pasted.refusal}</p>
      ) : null}
      {pasted && "outcome" in pasted ? (
        <section>
          <p data-testid="pasted-summary">{pasted.outcome.summary}</p>
          <pre data-testid="pasted-state">{pasted.outcome.state}</pre>
        </section>
      ) : null}
    </main>
  );
}
