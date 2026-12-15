import { expect, test } from "vitest";
import { programs } from "./simulation/programs";
import { runExample } from "./simulation/runtime";
import { labs, lessons } from "./content/labs";
test("a held input produces one pulse until the next rising edge", () => {
  const commands = [false, true, true, false, true].map((Beam) => ({
    duration: 10,
    changes: { Beam },
  }));
  const { history } = runExample(programs.edges, commands);
  expect(history.map((f) => f.values.Rising)).toEqual([
    false,
    true,
    false,
    false,
    true,
  ]);
  expect(history.map((f) => f.values.Falling)).toEqual([
    false,
    false,
    false,
    true,
    false,
  ]);
});
test("five path modules have lessons with unique storage keys", () => {
  expect(labs).toHaveLength(5);
  expect(labs.every((l) => l.lessons.length)).toBe(true);
  expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
});
