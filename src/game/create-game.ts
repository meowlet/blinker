import { Application, Container, type Ticker } from "pixi.js";

import { hudOf, sameHud, type Hud } from "@/game/hud";
import { bindKeyboard } from "@/game/input/keyboard";
import { createRecorder } from "@/game/input/recorder";
import { createFixedStep } from "@/game/loop/fixed-step";
import { createCamera } from "@/game/render/camera";
import { blendPoses, carPose } from "@/game/render/geometry";
import { createGuideView } from "@/game/render/guide-view";
import { installLabelFont } from "@/game/render/label-font";
import { COLOR } from "@/game/render/palette";
import { loadAssetBook, type AssetBook } from "@/game/render/asset-book";
import { gameTextures } from "@/game/render/game-textures";
import { createVehiclesView } from "@/game/render/vehicles-view";
import { createWalkersView } from "@/game/render/walkers-view";
import { createWorldView } from "@/game/render/world-view";
import type { Replay } from "@/game/sim/commands";
import type { Level } from "@/game/sim/level";
import { encodeReplay } from "@/game/sim/replay";
import { initialState } from "@/game/sim/run-state";
import { scoreRun, type RunResult } from "@/game/sim/score";
import { step } from "@/game/sim/step";
import {
  CRUISE_STEP,
  type BonusCode,
  type PenaltyCode,
} from "@/game/sim/tuning";
import { TICKS_PER_SECOND } from "@/game/sim/units";

export type { Hud } from "@/game/hud";

export type Game = {
  restart(): void;
  destroy(): void;
};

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
};

type Release = { beforeApp: (() => void)[]; afterApp: (() => void)[] };

function start(
  app: Application,
  host: HTMLElement,
  level: Level,
  events: GameEvents,
  release: Release,
  book: AssetBook,
): () => void {
  host.appendChild(app.canvas);

  const observer = new ResizeObserver(() => app.queueResize());
  observer.observe(host);
  release.beforeApp.push(() => observer.disconnect());

  const font = installLabelFont();
  release.afterApp.push(() => font.destroy());
  const world = createWorldView(level, font.family, book);
  release.afterApp.push(() => world.destroy());
  const guide = createGuideView(level, font.family);
  const vehicles = createVehiclesView(level, font.family, book);
  release.afterApp.push(() => vehicles.destroy());
  const walkers = createWalkersView(level);
  release.afterApp.push(() => walkers.destroy());
  const scene = new Container({ isRenderGroup: true });
  scene.addChild(
    world.roads,
    guide.route,
    world.markings,
    guide.root,
    walkers.root,
    vehicles.root,
    world.signs,
  );
  app.stage.addChild(scene, vehicles.speedLabel);

  const topLimit = Math.max(
    ...level.segments.flatMap((segment) => segment.limits.map((l) => l.mkmh)),
  );
  const camera = createCamera(scene, level.grip, topLimit + CRUISE_STEP);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const recorder = createRecorder();
  const clock = createFixedStep(TICKS_PER_SECOND);
  let state = initialState(level);
  let previous = state;
  let shown: Hud | null = null;
  let paused = false;
  let blend = 1;

  function advance(): void {
    previous = state;
    if (state.status !== "running") return;
    state = step(level, state, recorder.drain(state.tick));
    if (state.status !== "running")
      events.onEnd({
        result: scoreRun(level, state),
        replay: encodeReplay(level.id, recorder.recorded()),
        penalties: state.penalties.map(({ code }) => code),
        bonuses: state.bonuses.map(({ code }) => code),
      });
  }

  function draw(deltaMs: number, cut: boolean): void {
    const pose = blendPoses(
      carPose(level, previous.car),
      carPose(level, state.car),
      blend,
    );
    const speed =
      previous.car.speed + (state.car.speed - previous.car.speed) * blend;
    const view = { pose, speed, calm: calm.matches };
    if (cut) camera.snap(view);
    else camera.follow(view, deltaMs);
    world.setUpright(-camera.rotation, camera.pixelsPerMetre);
    world.drawLights(state.tick);
    walkers.draw(state.tick);
    guide.draw(state.car, camera.rotation);
    vehicles.draw({
      previous,
      state,
      blend,
      player: pose,
      camera,
      deltaMs,
      calm: calm.matches,
    });
    const hud = hudOf(level, state);
    if (shown === null || !sameHud(shown, hud)) {
      shown = hud;
      events.onHud(hud);
    }
  }

  const frame = (ticker: Ticker) => {
    blend = clock.advance(ticker.deltaMS, advance);
    draw(ticker.deltaMS, false);
  };

  function setPaused(next: boolean): void {
    if (paused === next) return;
    paused = next;
    if (paused) app.ticker.stop();
    else app.ticker.start();
    events.onPause(paused);
  }

  const layout = (width: number, height: number) => {
    camera.resize(width, height);
    draw(0, false);
    if (paused) app.render();
  };
  camera.resize(app.screen.width, app.screen.height);
  draw(0, true);
  app.renderer.on("resize", layout);
  release.beforeApp.push(() => app.renderer.off("resize", layout));
  app.ticker.add(frame);
  release.beforeApp.push(() => app.ticker.remove(frame));

  const restart = () => {
    state = initialState(level);
    previous = state;
    blend = 1;
    recorder.reset();
    events.onRestart();
    draw(0, true);
    setPaused(false);
  };
  const togglePause = () => {
    if (paused || state.status === "running") setPaused(!paused);
  };
  const pauseRun = () => {
    if (state.status === "running") setPaused(true);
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
  return restart;
}

export async function createGame(
  host: HTMLElement,
  level: Level,
  events: GameEvents,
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
    const restart = start(app, host, level, events, release, book);
    return {
      restart() {
        if (!destroyed) restart();
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
