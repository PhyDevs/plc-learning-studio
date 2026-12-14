import { create } from "zustand";
import { lessons } from "./content/labs";

interface Preferences {
  light: boolean;
  completed: string[];
}

interface Progress extends Preferences {
  sessionOnly: boolean;
  toggleTheme(): void;
  toggle(id: string): void;
}

// Preserve the existing Zustand v1 storage envelope. Only restore data fields.
const key = "plc-studio-v1";
const defaults: Preferences = { light: false, completed: [] };
const lessonIds = new Set(lessons.map(({ id }) => id));

function readPreferences() {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { ...defaults, sessionOnly: true };
  }
  try {
    const { state, version } = JSON.parse(raw ?? "{}");
    if (version === 0 && state) {
      const completed = Array.isArray(state.completed)
        ? state.completed.filter(
            (id: unknown): id is string =>
              typeof id === "string" && lessonIds.has(id),
          )
        : [];
      return {
        light: state.light === true,
        completed: [...new Set<string>(completed)],
        sessionOnly: false,
      };
    }
  } catch {
    // A truncated value should not prevent the dashboard from opening.
  }
  return { ...defaults, sessionOnly: false };
}

function save(state: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify({ state, version: 0 }));
    return { ...state, sessionOnly: false };
  } catch {
    return { ...state, sessionOnly: true };
  }
}

export const useProgress = create<Progress>((set) => ({
  ...readPreferences(),
  toggleTheme: () =>
    set(({ light, completed }) => save({ light: !light, completed })),
  toggle: (id) =>
    set(({ light, completed }) =>
      save({
        light,
        completed: completed.includes(id)
          ? completed.filter((x) => x !== id)
          : [...completed, id],
      }),
    ),
}));
