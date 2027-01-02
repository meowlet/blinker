"use client";

import { useEffect, useState, type FormEvent } from "react";

const MAX_TEXT = 2_000_000;

type Shown = { text: string; summary: string };
type Checked = Shown & { name: string; matches: boolean };
type Pasted = { shown: Shown } | { refusal: string } | null;

type Tools = { run: (value: unknown) => Shown };

let tools: Promise<Tools> | null = null;

function loadTools(): Promise<Tools> {
  tools ??= Promise.all([
    import("@/game/levels"),
    import("@/game/sim/replay"),
    import("@/game/sim/replays/trace"),
  ]).then(([{ loadLevel }, { readReplay }, { replayOutcome }]) => {
    const level = loadLevel("test-town");
    return {
      run: (value) => {
        const outcome = replayOutcome(level, readReplay(value));
        const { status, ticks, totalMs, stars } = outcome.score;
        const faults = outcome.end.penalties.length;
        return {
          text: JSON.stringify(outcome),
          summary: `${status} · ${ticks} bước · ${faults} lỗi · tổng ${totalMs} ms · ${stars} sao · vết ${outcome.trace}`,
        };
      },
    };
  });
  return tools;
}

async function checkSamples(): Promise<Checked[]> {
  const [{ run }, { SAMPLES }] = await Promise.all([
    loadTools(),
    import("@/game/sim/replays"),
  ]);
  return SAMPLES.map(({ name, replay, expected }) => {
    const shown = run(replay);
    return { name, ...shown, matches: shown.text === expected };
  });
}

async function runPasted(text: string): Promise<Pasted> {
  if (text.length > MAX_TEXT) return { refusal: "replay quá dài" };
  try {
    const { run } = await loadTools();
    const value: unknown = JSON.parse(text);
    return { shown: run(value) };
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
        Trình duyệt này chạy lại các replay mẫu và so trạng thái cuối, vết của
        từng bước và điểm với kết quả đã lưu từ Node.
      </p>
      {failed ? <p role="alert">Không chạy được replay mẫu.</p> : null}
      {checked === null && !failed ? <p>Đang chạy…</p> : null}
      {checked?.map(({ name, text, summary, matches }) => (
        <section key={name} data-replay={name}>
          <h2>{name}</h2>
          <p>
            <strong data-testid="verdict" data-match={matches}>
              {matches ? "Khớp với Node" : "Lệch với Node"}
            </strong>
            {" · "}
            <span data-testid="summary">{summary}</span>
          </p>
          <pre data-testid="outcome">{text}</pre>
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
        />
        <button type="submit">Chạy replay</button>
      </form>
      {pasted && "refusal" in pasted ? (
        <p role="alert">Không chạy được: {pasted.refusal}</p>
      ) : null}
      {pasted && "shown" in pasted ? (
        <section>
          <p data-testid="pasted-summary">{pasted.shown.summary}</p>
          <pre data-testid="pasted-outcome">{pasted.shown.text}</pre>
        </section>
      ) : null}
    </main>
  );
}
