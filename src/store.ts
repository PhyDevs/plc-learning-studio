import { create } from "zustand";
import { byLesson } from "./content/path";
import { decodePreferences, evidence, type Preferences } from "./learning";

interface Progress extends Preferences {
  sessionOnly: boolean;
  toggleTheme(): void;
  toggleRead(id: string): void;
  record(id: string, passed: boolean): void;
}

const key = "plc-studio-v1";
function readPreferences() {
  try {
    return {
      ...decodePreferences(localStorage.getItem(key)),
      sessionOnly: false,
    };
  } catch {
    return { ...decodePreferences(null), sessionOnly: true };
  }
}

function save({ light, read, practiced, demonstrated }: Preferences) {
  const state = { light, read, practiced, demonstrated };
  try {
    localStorage.setItem(key, JSON.stringify({ state, version: 1 }));
    return { ...state, sessionOnly: false };
  } catch {
    return { ...state, sessionOnly: true };
  }
}

export const useProgress = create<Progress>((set) => ({
  ...readPreferences(),
  toggleTheme: () => set((p) => save({ ...p, light: !p.light })),
  toggleRead: (id) =>
    set((p) =>
      !byLesson.has(id)
        ? p
        : save({
            ...p,
            read: p.read.includes(id)
              ? p.read.filter((k) => k !== id)
              : [...p.read, id],
          }),
    ),
  record: (id, passed) =>
    set((p) => {
      const updated = evidence(p, id, passed);
      return updated.practiced === p.practiced &&
        updated.demonstrated === p.demonstrated
        ? p
        : save({ light: p.light, ...updated });
    }),
}));
