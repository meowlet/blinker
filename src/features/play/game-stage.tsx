"use client";

import { useEffect, useRef, useState } from "react";

export function GameStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [blinks, setBlinks] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const ready = import("@/game/create-game").then(({ createGame }) =>
      createGame(host, { onBlinks: setBlinks }),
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
      <output className="hud" data-testid="hud-blinks">
        {blinks}
      </output>
      {failed && (
        <p className="stage-error" role="alert">
          The game could not start. Reload the page.
        </p>
      )}
    </main>
  );
}
