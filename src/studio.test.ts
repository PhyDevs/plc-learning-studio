import { expect, test } from "vitest";
import { edgeDetector } from "./simulation/scan";
import { labs, lessons } from "./content/labs";
test("a held input produces one pulse until the next rising edge", () => {
  let state = edgeDetector.initial();
  expect(
    [false, true, true, false, true].map((sample) => {
      state = edgeDetector.step(state, sample);
      return state.rising;
    }),
  ).toEqual([false, true, false, false, true]);
  expect(state.cycle).toBe(5);
});
test("all four modules have lessons with unique storage keys", () => {
  expect(labs).toHaveLength(4);
  expect(labs.every((l) => l.lessons.length)).toBe(true);
  expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
});
