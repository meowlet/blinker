import { Container } from "pixi.js";

import type { Level } from "@/game/sim/level";
import type { RunState } from "@/game/sim/run-state";
import { CRUISE_STEP } from "@/game/sim/tuning";

import type { AssetBook } from "./asset-book";
import { createCamera } from "./camera";
import { blendPoses, carPose } from "./geometry";
import { createGuideView } from "./guide-view";
import { installLabelFont } from "./label-font";
import { createMinimapView } from "./minimap-view";
import { createVehiclesView } from "./vehicles-view";
import { createWalkersView } from "./walkers-view";
import { createWorldView } from "./world-view";

export type StageFrame = {
  previous: RunState;
  state: RunState;
  blend: number;
  deltaMs: number;
  cut: boolean;
};

export type StageView = {
  resize(width: number, height: number): void;
  draw(frame: StageFrame): void;
  destroy(): void;
};

export function createStageView(
  stage: Container,
  level: Level,
  book: AssetBook,
): StageView {
  const font = installLabelFont();
  const world = createWorldView(level, font.family, book);
  const guide = createGuideView(level, font.family);
  const vehicles = createVehiclesView(level, book);
  const walkers = createWalkersView(level, book);
  const scene = new Container({ isRenderGroup: true });
  scene.addChild(
    world.roads,
    world.scenery,
    world.markings,
    guide.root,
    walkers.root,
    vehicles.root,
    world.signs,
  );
  const minimap = createMinimapView(level);
  stage.addChild(scene, minimap.root);

  const topLimit = Math.max(
    ...level.segments.flatMap((segment) => segment.limits.map((l) => l.mkmh)),
  );
  const camera = createCamera(scene, level.grip, topLimit + CRUISE_STEP);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  return {
    resize(width, height) {
      camera.resize(width, height);
      minimap.resize(width, height);
    },
    draw({ previous, state, blend, deltaMs, cut }) {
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
      guide.draw(state.car, camera.rotation, camera.pixelsPerMetre);
      minimap.draw({
        pose,
        place: state.car.place,
        deltaMs,
        calm: calm.matches || cut,
      });
      vehicles.draw({
        previous,
        state,
        blend,
        player: pose,
        deltaMs,
        calm: calm.matches,
      });
    },
    destroy() {
      minimap.destroy();
      vehicles.destroy();
      world.destroy();
      font.destroy();
    },
  };
}
