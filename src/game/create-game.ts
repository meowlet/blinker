import { Application, type Ticker } from "pixi.js";

import type { SoundStatus } from "@/game/audio/cues";
import { createSoundDirector } from "@/game/audio/sound-director";
import { createWebAudioOutput } from "@/game/audio/web-audio-output";
import { hudOf, sameHud, type Hud } from "@/game/hud";
import { LANES_CLEAR, laneWarning } from "@/game/lane-clear";
import { trackTurnEntry } from "@/game/next-turn";
import { bindKeyboard } from "@/game/input/keyboard";
import { createRecorder } from "@/game/input/recorder";
import { createFixedStep } from "@/game/loop/fixed-step";
import { COLOR } from "@/game/render/palette";
import { loadAssetBook, type AssetBook } from "@/game/render/asset-book";
import { gameTextures } from "@/game/render/game-textures";
import { createStageView } from "@/game/render/stage-view";
import type { Replay } from "@/game/sim/commands";
import type { Level } from "@/game/sim/level";
import { encodeReplay } from "@/game/sim/replay";
import { initialState } from "@/game/sim/run-state";
import { scoreRun, type RunResult } from "@/game/sim/score";
import { step } from "@/game/sim/step";
import type { BonusCode, PenaltyCode } from "@/game/sim/tuning";
import { TICKS_PER_SECOND } from "@/game/sim/units";

export type { Hud } from "@/game/hud";

export type Game = {
  restart(): void;
  setMuted(muted: boolean): void;
  soundLevel(): number;
  destroy(): void;
};

export type GameOptions = { muted: boolean };

export type RunEnd = {
  result: RunResult;
  replay: Replay;
  penalties: PenaltyCode[];
  bonuses: BonusCode[];
};

export type GameEvents = {
  onHud(hud: Hud): void;
  onEnd(end: RunEnd): void;
  onPause(paused: boolean): void;
  onRestart(): void;
  onSound(status: SoundStatus): void;
};

type Release = { beforeApp: (() => void)[]; afterApp: (() => void)[] };

function start(
  app: Application,
  host: HTMLElement,
  level: Level,
  events: GameEvents,
  release: Release,
  book: AssetBook,
  options: GameOptions,
): Omit<Game, "destroy"> {
  host.appendChild(app.canvas);

  const output = createWebAudioOutput((status) => events.onSound(status));
  const sound = createSoundDirector(output);
  sound.setMuted(options.muted);
  release.beforeApp.push(() => sound.destroy());

  const observer = new ResizeObserver(() => app.queueResize());
  observer.observe(host);
  release.beforeApp.push(() => observer.disconnect());

  const view = createStageView(app.stage, level, book);
  release.afterApp.push(() => view.destroy());
  const recorder = createRecorder();
  const clock = createFixedStep(TICKS_PER_SECOND);
  let state = initialState(level);
  let previous = state;
  let shown: Hud | null = null;
  let ringEntry: number | undefined;
  let laneBusy = LANES_CLEAR;
  let paused = false;
  let blend = 1;

  function advance(): void {
    previous = state;
    if (state.status !== "running") return;
    const before = { state, laneBusy };
    state = step(level, state, recorder.drain(state.tick));
    ringEntry = trackTurnEntry(level, level.guide, state.car, ringEntry);
    laneBusy = laneWarning(level, state, laneBusy);
    sound.tick(before, { state, laneBusy });
    if (state.status === "running") return;
    const result = scoreRun(level, state);
    sound.ended(result);
    events.onEnd({
      result,
      replay: encodeReplay(level.id, recorder.recorded()),
      penalties: state.penalties.map(({ code }) => code),
      bonuses: state.bonuses.map(({ code }) => code),
    });
  }

  function draw(deltaMs: number, cut: boolean): void {
    view.draw({ previous, state, blend, deltaMs, cut });
    const hud = hudOf(level, state, ringEntry, laneBusy);
    sound.hud(shown, hud);
    sound.frame(state);
    if (shown === null || !sameHud(shown, hud)) {
      shown = hud;
      events.onHud(hud);
    }
  }

  const frame = (ticker: Ticker) => {
    blend = clock.advance(ticker.deltaMS, advance);
    draw(ticker.deltaMS, false);
  };

  function setPaused(next: boolean, byPlayer: boolean): void {
    if (paused === next) return;
    paused = next;
    if (paused) app.ticker.stop();
    else app.ticker.start();
    sound.setPaused(paused, byPlayer);
    events.onPause(paused);
  }

  const layout = (width: number, height: number) => {
    view.resize(width, height);
    draw(0, false);
    if (paused) app.render();
  };
  view.resize(app.screen.width, app.screen.height);
  draw(0, true);
  app.renderer.on("resize", layout);
  release.beforeApp.push(() => app.renderer.off("resize", layout));
  app.ticker.add(frame);
  release.beforeApp.push(() => app.ticker.remove(frame));

  const restart = () => {
    state = initialState(level);
    previous = state;
    ringEntry = undefined;
    laneBusy = LANES_CLEAR;
    blend = 1;
    recorder.reset();
    sound.restarted();
    events.onRestart();
    draw(0, true);
    setPaused(false, false);
  };
  const togglePause = () => {
    if (paused || state.status === "running") setPaused(!paused, true);
  };
  const pauseRun = () => {
    if (state.status === "running") setPaused(true, false);
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") pauseRun();
  };
  window.addEventListener("blur", pauseRun);
  document.addEventListener("visibilitychange", onVisibility);
  release.beforeApp.push(() => {
    window.removeEventListener("blur", pauseRun);
    document.removeEventListener("visibilitychange", onVisibility);
  });
  release.beforeApp.push(
    bindKeyboard(recorder, {
      onRestart: restart,
      onPause: togglePause,
      acceptsPresses: () => !paused,
    }),
  );
  return {
    restart,
    setMuted: (muted) => sound.setMuted(muted),
    soundLevel: () => output.level(),
  };
}

export async function createGame(
  host: HTMLElement,
  level: Level,
  events: GameEvents,
  options: GameOptions,
): Promise<Game> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: COLOR.ground,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
  });

  const release: Release = { beforeApp: [], afterApp: [] };
  let destroyed = false;
  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    for (const free of release.beforeApp) free();
    app.destroy(
      { removeView: true, releaseGlobalResources: true },
      { children: true },
    );
    for (const free of release.afterApp.toReversed()) free();
  }

  try {
    const book = await loadAssetBook(
      gameTextures(level),
      window.devicePixelRatio,
    );
    release.afterApp.push(() => book.destroy());
    const game = start(app, host, level, events, release, book, options);
    return {
      restart() {
        if (!destroyed) game.restart();
      },
      setMuted: game.setMuted,
      soundLevel: game.soundLevel,
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
