import { KEYMAP } from "./keymap";
import type { Recorder } from "./recorder";

export type KeyboardHandlers = {
  onRestart(): void;
  onPause(): void;
  acceptsPresses(): boolean;
};

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement)
  );
}

export function bindKeyboard(
  recorder: Recorder,
  handlers: KeyboardHandlers,
): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isEditable(event.target)) return;
    if (event.code === "Tab") {
      event.preventDefault();
      return;
    }
    if (event.code === "KeyR" || event.code === "Escape") {
      event.preventDefault();
      if (event.repeat) return;
      if (event.code === "KeyR") handlers.onRestart();
      else handlers.onPause();
      return;
    }
    if (!Object.hasOwn(KEYMAP, event.code)) return;
    event.preventDefault();
    if (!event.repeat && handlers.acceptsPresses())
      recorder.keyDown(event.code);
  };
  const onKeyUp = (event: KeyboardEvent) => recorder.keyUp(event.code);
  const onBlur = () => recorder.releaseAll();
  const onVisibility = () => {
    if (document.visibilityState === "hidden") recorder.releaseAll();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
