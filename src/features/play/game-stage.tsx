"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { SoundStatus } from "@/game/audio/cues";

import type { Game, RunEnd } from "@/game/create-game";
import type { Hud as HudValues } from "@/game/hud";
import type { Replay } from "@/game/sim/commands";
import type { Level } from "@/game/sim/level";

import { Hud, IDLE_HUD } from "./hud";
import { ResultPanel } from "./result-panel";
import { onSoundPrefs, saveSoundMuted, soundMuted } from "./sound-prefs";

declare global {
  interface Window {
    __lastReplay?: Replay;
  }
}

const SOUND_READING =
  process.env.NODE_ENV !== "production" ||
  process.env.NEXT_PUBLIC_DEV_PAGES === "1";

let town: Promise<Level> | null = null;

function loadTown(): Promise<Level> {
  town ??= import("@/game/levels").then(({ loadLevel }) =>
    loadLevel("test-town"),
  );
  return town;
}

export function GameStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudValues>(IDLE_HUD);
  const [end, setEnd] = useState<RunEnd | null>(null);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [sound, setSound] = useState<SoundStatus>("locked");
  const muted = useSyncExternalStore(onSoundPrefs, soundMuted, () => false);

  function setMuted(next: boolean): void {
    saveSoundMuted(next);
    gameRef.current?.setMuted(next);
  }

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let live = true;
    let reading = 0;

    const game: Promise<Game | null> = Promise.all([
      import("@/game/create-game"),
      loadTown(),
    ]).then(([{ createGame }, level]) =>
      live
        ? createGame(
            host,
            level,
            {
              onHud: (next) => {
                if (live) setHud(next);
              },
              onEnd: (next) => {
                if (!live) return;
                setEnd(next);
                if (process.env.NODE_ENV !== "production")
                  Object.assign(window, { __lastReplay: next.replay });
              },
              onPause: (next) => {
                if (live) setPaused(next);
              },
              onRestart: () => {
                if (live) setEnd(null);
              },
              onSound: (next) => {
                if (live) setSound(next);
              },
            },
            { muted: soundMuted() },
          )
        : null,
    );
    void game.then(
      (made) => {
        if (!live || !made) return;
        gameRef.current = made;
        setReady(true);
        if (!SOUND_READING) return;
        reading = requestAnimationFrame(function read() {
          host.dataset.soundPeak = made.soundLevel().toFixed(4);
          reading = requestAnimationFrame(read);
        });
      },
      () => {
        if (live) setFailed(true);
      },
    );

    return () => {
      live = false;
      cancelAnimationFrame(reading);
      gameRef.current = null;
      void game.then(
        (made) => made?.destroy(),
        () => undefined,
      );
    };
  }, []);

  return (
    <main className="stage" data-ready={ready}>
      <div ref={hostRef} className="stage-canvas" />
      <Hud
        hud={hud}
        paused={paused}
        inert={end !== null}
        sound={sound}
        muted={muted}
        onMuted={setMuted}
      />
      {paused && end === null ? (
        <output className="plate stage-paused">
          <strong>Tạm dừng</strong>
          <i aria-hidden />
          <span>
            <kbd>Esc</kbd> chạy tiếp
          </span>
          <span>
            <kbd>R</kbd> chơi lại
          </span>
        </output>
      ) : null}
      {end === null ? null : (
        <ResultPanel end={end} onAgain={() => gameRef.current?.restart()} />
      )}
      {failed ? (
        <p className="stage-error" role="alert">
          Không khởi động được game. Hãy tải lại trang.
        </p>
      ) : null}
    </main>
  );
}
