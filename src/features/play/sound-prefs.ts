export type SoundPrefs = { muted: boolean };

export const SOUND_PREFS_KEY = "blinker:sound";
const VERSION = 1;
const DEFAULTS: SoundPrefs = { muted: false };

let session: SoundPrefs | null = null;
const listeners = new Set<() => void>();

export function parseSoundPrefs(raw: string | null): SoundPrefs {
  if (raw === null) return DEFAULTS;
  try {
    const found: unknown = JSON.parse(raw);
    if (typeof found !== "object" || found === null) return DEFAULTS;
    if (!("v" in found) || found.v !== VERSION) return DEFAULTS;
    if (!("muted" in found) || typeof found.muted !== "boolean")
      return DEFAULTS;
    return { muted: found.muted };
  } catch {
    return DEFAULTS;
  }
}

function stored(): SoundPrefs {
  try {
    return parseSoundPrefs(window.localStorage.getItem(SOUND_PREFS_KEY));
  } catch {
    return DEFAULTS;
  }
}

export function soundMuted(): boolean {
  return (session ?? stored()).muted;
}

function store(muted: boolean): void {
  try {
    window.localStorage.setItem(
      SOUND_PREFS_KEY,
      JSON.stringify({ v: VERSION, muted }),
    );
  } catch {
    return;
  }
}

export function saveSoundMuted(muted: boolean): void {
  session = { muted };
  store(muted);
  for (const changed of listeners) changed();
}

export function onSoundPrefs(changed: () => void): () => void {
  listeners.add(changed);
  return () => {
    listeners.delete(changed);
  };
}
