export const TOUCH_CONTROLS_STORAGE_KEY = 'evo_shore_touch_controls_v1';

export interface SimpleKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): SimpleKeyValueStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

/**
 * Touch controls are STRICTLY opt-in via Settings and never auto-enable on their own
 * (nor re-enable after returning from the Creature Editor or reloading the page).
 */
export function readTouchControlsEnabled(storage: SimpleKeyValueStorage | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(TOUCH_CONTROLS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeTouchControlsEnabled(
  enabled: boolean,
  storage: SimpleKeyValueStorage | null = getDefaultStorage()
): boolean {
  const normalized = Boolean(enabled);
  if (storage) {
    try {
      storage.setItem(TOUCH_CONTROLS_STORAGE_KEY, normalized ? '1' : '0');
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }
  return normalized;
}
