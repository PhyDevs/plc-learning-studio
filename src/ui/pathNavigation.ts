import { createContext, useContext } from "react";
import { path } from "../content/path";
import { lessons } from "../content/labs";
import type { Lesson } from "../model";

// Lesson pickers and dependency links still use their original module order.
// The path controls traverse the curriculum only when launched from the path.
export const PathNavigation = createContext<{
  following: boolean;
  follow: (index: number) => void;
}>({ following: false, follow: () => {} });
export function usePathControls(lesson: Lesson) {
  const { following, follow } = useContext(PathNavigation);
  if (!following) return;
  const i = path.findIndex((s) => s.lesson === lesson);
  const next = path[i + 1]?.lesson;
  return {
    previous:
      i === 0 ? undefined : () => follow(lessons.indexOf(path[i - 1].lesson)),
    next: () => follow(next ? lessons.indexOf(next) : -1),
    label: next ? "Next on path" : "Dashboard",
    title: next?.title ?? "Dashboard",
  };
}
