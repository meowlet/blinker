"use client";

import { useEffect, type MouseEvent } from "react";

import type { SoundStatus } from "@/game/audio/cues";

const TOGGLE_CODE = "KeyM";
const STATUS_TEXT: Record<SoundStatus, string> = {
  locked: "Tiếng: bấm phím bất kỳ để bật",
  on: "Tiếng bật",
  failed: "Không có tiếng",
};

export function SoundToggle({
  status,
  muted,
  onMuted,
}: {
  status: SoundStatus;
  muted: boolean;
  onMuted: (muted: boolean) => void;
}) {
  const dead = status === "failed";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.code !== TOGGLE_CODE || event.repeat || dead) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      onMuted(!muted);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dead, muted, onMuted]);

  function toggle(event: MouseEvent<HTMLButtonElement>): void {
    onMuted(!muted);
    event.currentTarget.blur();
  }

  return (
    <button
      type="button"
      className="plate plate-dark hud-sound"
      tabIndex={-1}
      aria-pressed={muted}
      aria-keyshortcuts="M"
      data-sound={status}
      disabled={dead}
      onClick={toggle}
    >
      <span>{muted && !dead ? "Tiếng tắt" : STATUS_TEXT[status]}</span>
      <kbd>M</kbd>
    </button>
  );
}
