import { Application } from "pixi.js";
import { createFixedStep } from "@/game/loop/fixed-step";
import { createBlinkerView } from "@/game/render/blinker-view";
import { INITIAL_STATE, step, TICKS_PER_SECOND } from "@/game/sim/state";

export type Game = {
  destroy(): void;
};

export type GameEvents = {
  onBlinks(blinks: number): void;
};

export async function createGame(
  host: HTMLElement,
  events: GameEvents,
): Promise<Game> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: "#0b0d12",
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
  });
  host.appendChild(app.canvas);

  const observer = new ResizeObserver(() => app.queueResize());
  observer.observe(host);

  const view = createBlinkerView();
  app.stage.addChild(view.root);

  const layout = (width: number, height: number) => {
    view.root.position.set(width / 2, height / 2);
  };
  layout(app.screen.width, app.screen.height);
  app.renderer.on("resize", layout);

  const clock = createFixedStep(TICKS_PER_SECOND);
  let state = INITIAL_STATE;

  app.ticker.add((ticker) => {
    const blinksBefore = state.blinks;
    clock.advance(ticker.deltaMS, () => {
      state = step(state);
    });
    view.draw(state);
    if (state.blinks !== blinksBefore) events.onBlinks(state.blinks);
  });

  return {
    destroy() {
      observer.disconnect();
      app.destroy(
        { removeView: true, releaseGlobalResources: true },
        { children: true },
      );
    },
  };
}
