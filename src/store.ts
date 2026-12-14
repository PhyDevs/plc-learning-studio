import { create } from "zustand";
import { persist } from "zustand/middleware";
interface Progress {
  light: boolean;
  completed: string[];
  toggleTheme(): void;
  toggle(id: string): void;
}
export const useProgress = create<Progress>()(
  persist(
    (set) => ({
      light: false,
      completed: [],
      toggleTheme: () => set((s) => ({ light: !s.light })),
      toggle: (id) =>
        set(({ completed }) => ({
          completed: completed.includes(id)
            ? completed.filter((x) => x !== id)
            : [...completed, id],
        })),
    }),
    { name: "plc-studio-v1" },
  ),
);
