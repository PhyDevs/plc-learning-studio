import { byLesson, path } from "./content/path";
import { axopenOrientation } from "./content/axopen";
import { arena } from "./content/arena";

export interface ProgressRecord {
  read: string[];
  practiced: string[];
  demonstrated: string[];
}
export interface Preferences extends ProgressRecord {
  light: boolean;
}

export const hasExercise = (id: string) =>
  byLesson.has(id) && id !== axopenOrientation.id;
export const exerciseCount = path.filter((s) =>
  hasExercise(s.lesson.id),
).length;

export function decodePreferences(raw: string | null): Preferences {
  const clean = (data: unknown): string[] =>
    Array.isArray(data)
      ? [
          ...new Set(
            data.filter(
              (id): id is string => typeof id === "string" && byLesson.has(id),
            ),
          ),
        ]
      : [];
  const empty = { light: false, read: [], practiced: [], demonstrated: [] };
  try {
    const { state, version } = JSON.parse(raw ?? "{}");
    if (!state || (version !== 0 && version !== 1)) return empty;
    const light = state.light === true;
    if (version === 0) {
      // Only a solved Arena incident previously required a checked diagnosis.
      const legacy = clean(state.completed);
      const solved = legacy.filter((id) => arena.some((c) => c.id === id));
      return {
        light,
        read: legacy.filter((id) => !solved.includes(id)),
        practiced: solved,
        demonstrated: solved,
      };
    }
    const demonstrated = clean(state.demonstrated).filter(hasExercise);
    return {
      light,
      read: clean(state.read),
      demonstrated,
      practiced: [
        ...new Set([
          ...clean(state.practiced).filter(hasExercise),
          ...demonstrated,
        ]),
      ],
    };
  } catch {
    return empty;
  }
}

export function evidence(
  p: ProgressRecord,
  id: string,
  passed: boolean,
): ProgressRecord {
  if (!hasExercise(id)) return p;
  const add = (list: string[]) => (list.includes(id) ? list : [...list, id]);
  return {
    read: p.read,
    practiced: add(p.practiced),
    demonstrated: passed ? add(p.demonstrated) : p.demonstrated,
  };
}

export const covered = (p: ProgressRecord, id: string) =>
  p.read.includes(id) || p.demonstrated.includes(id);

export function recommend(p: ProgressRecord, current?: string) {
  // A reader may skip ahead. Walk the whole prerequisite chain even when
  // a direct prerequisite was already visited out of order.
  const remaining = (id: string) => id !== current && !covered(p, id);
  const ancestors = new Set<string>();
  function visit(id: string) {
    for (const before of byLesson.get(id)!.requires) {
      if (ancestors.has(before)) continue;
      ancestors.add(before);
      visit(before);
    }
  }
  if (current) visit(current);
  const firstGap = path.find(
    ({ lesson: { id } }) => ancestors.has(id) && remaining(id),
  );
  if (firstGap) return { step: firstGap, reason: "Review prerequisite" };
  const ready = path.filter(
    ({ lesson: { id }, requires }) =>
      remaining(id) && requires.every((k) => !remaining(k)),
  );
  const next = current
    ? ready.find((s) => s.requires.includes(current))
    : undefined;
  if (next || ready.length)
    return {
      step: next ?? ready[0],
      reason: current ? "After this lesson" : "Recommended",
    };
  const exercise = path.find(
    ({ lesson: { id } }) =>
      id !== current && hasExercise(id) && !p.demonstrated.includes(id),
  );
  if (exercise) return { step: exercise, reason: "Practice next" };
}
