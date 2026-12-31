"use client";

import { useEffect, useRef, useState } from "react";

import type { Level } from "@/game/sim/level";

let town: Promise<Level> | null = null;

function loadTown(): Promise<Level> {
  town ??= import("@/game/levels").then(({ loadLevel }) =>
    loadLevel("test-town"),
  );
  return town;
}

export function GameStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [kmh, setKmh] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const ready = Promise.all([import("@/game/create-game"), loadTown()]).then(
      ([{ createGame }, level]) =>
        createGame(host, level, {
          onHud: (hud) => setKmh(hud.kmh),
          onEnd: () => undefined,
        }),
    );
    ready.catch(() => setFailed(true));

    return () => {
      void ready.then(
        (game) => game.destroy(),
        () => undefined,
      );
    };
  }, []);

  return (
    <main className="stage">
      <div ref={hostRef} className="stage-canvas" />
      <output className="hud" data-testid="hud-speed">
        {kmh}
      </output>
      {failed && (
        <p className="stage-error" role="alert">
          The game could not start. Reload the page.
        </p>
      )}
    </main>
  );
}
