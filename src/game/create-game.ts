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
import { createVehiclesView } from "@/game/render/vehicles-view";
import { createWorldView } from "@/game/render/world-view";
import type { Replay } from "@/game/sim/commands";
import type { Level } from "@/game/sim/level";
import { encodeReplay } from "@/game/sim/replay";
import { initialState } from "@/game/sim/run-state";
import { scoreRun, type RunResult } from "@/game/sim/score";
import { step } from "@/game/sim/step";
import { TICKS_PER_SECOND } from "@/game/sim/units";

export type { Hud } from "@/game/hud";

export type Game = {
  restart(): void;
  destroy(): void;
};

export type GameEvents = {
  onHud(hud: Hud): void;
  onEnd(result: RunResult, replay: Replay): void;
};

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
  host.appendChild(app.canvas);

  const observer = new ResizeObserver(() => app.queueResize());
  observer.observe(host);

  const font = installLabelFont();
  const world = createWorldView(level, font.family);
  const guide = createGuideView(level, font.family);
  const vehicles = createVehiclesView(font.family);
  const scene = new Container({ isRenderGroup: true });
  scene.addChild(world.ground, guide.root, vehicles.root, world.signs);
  app.stage.addChild(scene, vehicles.speedLabel);

  const camera = createCamera(scene);
  const recorder = createRecorder();
  const clock = createFixedStep(TICKS_PER_SECOND);
  let state = initialState(level);
  let previous = state;
  let shown: Hud | null = null;
  let paused = false;

  function advance(): void {
    if (state.status !== "running") {
      previous = state;
      return;
    }
    previous = state;
    state = step(level, state, recorder.drain(state.tick));
    if (state.status !== "running")
      events.onEnd(
        scoreRun(level, state),
        encodeReplay(level.id, recorder.recorded()),
      );
  }

  function draw(blend: number, deltaMs: number, cut: boolean): void {
    const pose = blendPoses(
      carPose(level, previous.car),
      carPose(level, state.car),
      blend,
    );
    if (cut) camera.snap(pose);
    else camera.follow(pose, deltaMs);
    world.setUpright(-camera.rotation);
    guide.draw(state.car, camera.rotation);
    vehicles.draw(level, state, pose, camera);
    const hud = hudOf(level, state);
    if (shown === null || !sameHud(shown, hud)) {
      shown = hud;
      events.onHud(hud);
    }
  }

  const frame = (ticker: Ticker) => {
    draw(clock.advance(ticker.deltaMS, advance), ticker.deltaMS, false);
  };

  function setPaused(next: boolean): void {
    if (paused === next) return;
    paused = next;
    if (paused) {
      recorder.releaseAll();
      app.ticker.stop();
    } else app.ticker.start();
  }

  function restart(): void {
    state = initialState(level);
    previous = state;
    recorder.reset();
    draw(1, 0, true);
    setPaused(false);
  }

  const layout = (width: number, height: number) => {
    camera.resize(width, height);
    draw(1, 0, true);
    if (paused) app.render();
  };
  layout(app.screen.width, app.screen.height);
  app.renderer.on("resize", layout);
  app.ticker.add(frame);

  const unbindKeyboard = bindKeyboard(recorder, {
    onRestart: restart,
    onPause: () => setPaused(!paused),
    acceptsPresses: () => !paused,
  });

  return {
    restart,
    destroy() {
      unbindKeyboard();
      observer.disconnect();
      app.ticker.remove(frame);
      app.renderer.off("resize", layout);
      app.destroy(
        { removeView: true, releaseGlobalResources: true },
        { children: true },
      );
      world.destroy();
      vehicles.destroy();
      font.destroy();
    },
  };
}
