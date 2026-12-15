import inventory from "../docs/axopen-components.json?raw";
import type { Registry } from "./content/axopen";
import { project as entries } from "./content/ax/project";
import { describe, expect, it } from "vitest";
import { lessons } from "./content/labs";
import { byLesson, path, stages } from "./content/path";
import {
  decodePreferences,
  evidence,
  exerciseCount,
  recommend,
} from "./learning";
import {
  runtimePredictions,
  componentPredictions,
  type Prediction,
} from "./content/predictions";
import { runExample, type Program } from "./simulation/runtime";
import { programs } from "./simulation/programs";
import { benches } from "./simulation/axopen/programs";
import { runtimeLessons } from "./content/runtime";
import { practiceLessons, sourceLessons } from "./content/axopen/lessons";
import { observations } from "./content/axopen/observations";
import raw from "./content/axopen/readings.json?raw";
import type { Readings } from "./content/axopen/coverage";
import { axLessons } from "./content/ax/lessons";
import { unitLessons } from "./content/axunit/lessons";
import {
  advance,
  compareSuite,
  workflows,
  projectEvidence,
} from "./content/checkpoints";
import {
  execute,
  repair,
  changeSealLogic,
  start,
  type Command,
} from "./simulation/ax/workspace";
import { planSuite, runTests } from "./simulation/axunit";

const empty = decodePreferences(null);
describe("the cross-module path", () => {
  it("has exactly one step per lesson, prerequisites before use and real links", () => {
    expect(path).toHaveLength(lessons.length);
    expect(byLesson.size).toBe(lessons.length);
    expect(exerciseCount).toBe(lessons.length - 1);
    const seen = new Set<string>();
    for (const { lesson, requires, related, design } of path) {
      expect(lessons.includes(lesson)).toBe(true);
      expect(
        requires.every((k) => seen.has(k)),
        lesson.id,
      ).toBe(true);
      if (seen.size) expect(requires.length).toBeGreaterThan(0);
      expect(related.every((k) => k !== lesson.id && byLesson.has(k))).toBe(
        true,
      );
      expect(design).toBeTruthy();
      seen.add(lesson.id);
    }
    expect(
      stages.filter((s) => new Set(s.steps.map((l) => l.module)).size > 1)
        .length,
    ).toBeGreaterThan(4);
  });
  it("routes past reading and successful work, exposes earlier gaps and returns for practice", () => {
    expect(recommend(empty)?.step.lesson.id).toBe("scan");
    expect(recommend(evidence(empty, "scan", false))?.step.lesson.id).toBe(
      "scan",
    );
    expect(recommend(evidence(empty, "scan", true))?.step.lesson.id).toBe(
      "image",
    );
    expect(
      recommend({ ...empty, read: ["scan", "order"] }, "arena-order")?.step
        .lesson.id,
    ).toBe("image");
    const all = { ...empty, read: path.map((s) => s.lesson.id) };
    expect(recommend(all)?.reason).toBe("Practice next");
    expect(recommend({ ...all, demonstrated: all.read })).toBeUndefined();
    const prefix = { ...empty, read: ["scan", "image", "order"] };
    expect(recommend(prefix)?.step.lesson.id).toBe("arena-order");
    expect(recommend(prefix, "order")?.step.lesson.id).toBe("arena-order");
  });
  it("migrates only validated legacy incidents as demonstrated", () => {
    const old = decodePreferences(
      JSON.stringify({
        version: 0,
        state: {
          light: true,
          completed: [
            "image",
            "image",
            "arena-ton",
            "axopen-object",
            null,
            "missing",
          ],
        },
      }),
    );
    expect(old).toEqual({
      light: true,
      read: ["image", "axopen-object"],
      practiced: ["arena-ton"],
      demonstrated: ["arena-ton"],
    });
    expect(
      decodePreferences(JSON.stringify({ version: 1, state: old })),
    ).toEqual(old);
    expect(
      decodePreferences(JSON.stringify({ version: 9, state: old })),
    ).toEqual(empty);
  });
  it("keeps orientation read-only, rejects declaration IDs and never downgrades a checked result", () => {
    const p = evidence(empty, "scan", false);
    expect(p.practiced).toEqual(["scan"]);
    expect(p.demonstrated).toEqual([]);
    const done = evidence(p, "scan", true);
    expect(evidence(done, "scan", false)).toEqual(done);
    for (const key of ["axopen-roadmap", "AXOpen.Core.AxoObject", "unknown"])
      expect(evidence(done, key, true)).toBe(done);
    const saved = decodePreferences(
      JSON.stringify({
        version: 1,
        state: {
          read: ["axopen-roadmap"],
          demonstrated: ["axopen-roadmap", "bad", "unit", "unit"],
          practiced: 10,
        },
      }),
    );
    expect(saved).toEqual({
      light: false,
      read: ["axopen-roadmap"],
      practiced: ["unit"],
      demonstrated: ["unit"],
    });
  });
});

function probe(program: Program, trial: Prediction) {
  const state = runExample(program, trial.commands);
  return trial.probes.map(([cycle, key]) => {
    const v = state.history[cycle - 1].values[key];
    expect(typeof v).toBe(typeof program.initial[key]);
    return v;
  });
}

// Independent expected observations for the two readings in each trace.
const samples: Record<string, [boolean | number, boolean | number]> = {
  scan: [true, false],
  image: [false, true],
  order: [true, false],
  lifetime: [1, 3],
  instances: [1, 2],
  edges: [false, true],
  ton: [30, 40],
  tof: [10, 0],
  tp: [true, false],
  tasks: [true, false],
  priority: [false, true],
  sequence: [1, 2],
  startup: [2, 1],
  "axopen-object": [1, 0],
  "axopen-context": [2, 3],
  "axopen-task-light": [false, 0],
  "axopen-task": [2, 0],
  "axopen-sequencer": [true, false],
  "axopen-step": [true, false],
  "axopen-component": [true, false],
  "axopen-messenger": [1, 0],
  "axopen-cylinder": [true, false],
  "axopen-drive": [true, false],
};
for (const { id } of runtimeLessons)
  it("predicts the observed " + id + " scan pair", () => {
    expect(probe(programs[id], runtimePredictions[id])).toEqual(samples[id]);
  });
for (const { id, component } of practiceLessons)
  it("predicts the modeled " + id + " scan pair", () => {
    expect(probe(benches[component], componentPredictions[component])).toEqual(
      samples[id],
    );
  });

const readings: Readings & { commit: string } = JSON.parse(raw);
for (const { id, component } of sourceLessons)
  it(
    "anchors the paper trace for " + id + " to a unique pinned passage",
    () => {
      const task = observations[id];
      const pages = readings.chapters[component].filter(
        (p) => p.title === task.passage,
      );
      expect(pages).toHaveLength(1);
      expect(pages[0].code.split("\n")[task.line - pages[0].first]).toContain(
        task.statement,
      );
    },
  );

type Action = Command | "repair" | "toggle";
const scripts: Record<keyof typeof workflows, Action[]> = {
  checkout: ["install", "tree"],
  manifest: ["make", "addTimer", "make"],
  catalog: ["addCatalog", "tree"],
  conflict: ["install", "align", "tree"],
  namespace: ["make", "repair", "make"],
  contract: ["make", "repair", "make"],
  migration: ["build", "make", "repair", "make"],
  compile: ["make", "repair", "make"],
  hardware: ["hwCompile", "repair", "hwCompile"],
  deployment: ["load", "hwCompile", "hwLoad", "make", "load"],
  pipeline: [
    "frozen",
    "install",
    "frozen",
    "make",
    "test",
    "toggle",
    "make",
    "test",
    "toggle",
    "make",
    "test",
  ],
};
for (const { setup } of axLessons)
  it("checks actual terminal outcomes in " + setup, () => {
    let project = start(setup),
      n = 0;
    expect(advance(setup, 0, execute(start("legacy"), "build"))).toBe(0);
    for (const action of scripts[setup]) {
      expect(n).toBeLessThan(workflows[setup].length);
      if (action === "repair") project = repair(project);
      else if (action === "toggle") project = changeSealLogic(project);
      else {
        const result = execute(project, action);
        n = advance(setup, n, result);
        project = result.workspace;
      }
    }
    expect(n).toBe(workflows[setup].length);
    const proof = projectEvidence[setup];
    expect(proof.valid(project)).toBe(true);
    expect(entries(project).some((e) => e.id === proof.file)).toBe(true);
    if (setup === "pipeline")
      expect(proof.valid(changeSealLogic(project))).toBe(false);
  });
it("a passing build alone cannot demonstrate investigation of the rejected target", () => {
  const project = repair(start("compile"));
  const run = execute(project, "make");
  expect(run.blocked).toBe(false);
  expect(advance("compile", 0, run)).toBe(0);
});

for (const { id, initial } of unitLessons)
  it(
    "requires a reproduced defect and a passing full suite at the same setting in " +
      id,
    () => {
      const good = planSuite(id, initial, false),
        bad = planSuite(id, initial, true);
      const detected = compareSuite(bad, runTests(bad));
      expect(detected.caught).toBe(initial);
      expect(detected.passed).toBe(false);
      expect(compareSuite(good, runTests(good)).passed).toBe(false);
      expect(
        compareSuite(good, runTests(good, good.tests[0].name), initial).passed,
      ).toBe(false);
      expect(compareSuite(good, runTests(good), initial + 1).passed).toBe(
        false,
      );
      expect(compareSuite(good, runTests(good), initial).passed).toBe(true);
    },
  );
it("a cadence that masks the dwell defect supplies no detection evidence", () => {
  const missed = planSuite("unit-dwell", 20, true);
  expect(compareSuite(missed, runTests(missed)).caught).toBeUndefined();
});

it("keeps the pinned topic prerequisites reachable from every AXOpen component lesson", () => {
  const { components, roadmap }: Registry = JSON.parse(inventory);
  const known = new Map<string, Set<string>>();
  for (const { lesson, requires } of path) {
    const topics = new Set(requires.flatMap((id) => [...known.get(id)!]));
    const study = [...practiceLessons, ...sourceLessons].find(
      (l) => l.id === lesson.id,
    );
    if (study) {
      const stage = components.find((c) => c.id === study.component)!.stage;
      const topic = roadmap.find((s) => s.id === stage)!;
      for (const dependency of topic.prerequisites)
        expect(
          topics.has(dependency),
          lesson.id + " requires " + dependency,
        ).toBe(true);
      topics.add(stage);
    }
    known.set(lesson.id, topics);
  }
});
