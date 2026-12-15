import { describe, expect, it } from "vitest";
import inventory from "../../../docs/axopen-components.json?raw";
import license from "../../../docs/AXOPEN_LICENSE.txt?raw";
import { axopenOrientation, type Registry } from "../axopen";
import { labs } from "../labs";
import {
  axopenLessons,
  componentLessons,
  deviceLessons,
  sourceLessons,
} from "./lessons";
import { guides } from "./guides";
import { commit, snippets, license as excerptLicense } from "./excerpts.json";

const { upstream, components, roadmap }: Registry = JSON.parse(inventory);

describe("AXOpen component lessons", () => {
  it("keeps the eight guides in prerequisite order before the two device exercises", () => {
    expect(labs.at(-1)?.lessons).toEqual([
      axopenOrientation,
      ...componentLessons,
      ...deviceLessons,
      ...sourceLessons,
    ]);
    expect(axopenLessons[0].id).toBe("axopen-roadmap");
    expect(componentLessons.map((l) => l.component)).toEqual(
      roadmap.slice(0, 8).map((s) => s.focus[0]),
    );
    expect(Object.keys(guides)).toEqual(
      componentLessons.map((l) => l.component),
    );
    const seen = new Set<string>();
    for (const lesson of componentLessons) {
      const item = components.find((c) => c.id === lesson.component)!;
      const stage = roadmap.find((s) => s.id === item.stage)!;
      expect(stage.prerequisites.every((key) => seen.has(key))).toBe(true);
      seen.add(item.stage);
    }
  });

  it("binds each excerpt to indexed ST, the revision and the full license", () => {
    expect(commit).toBe(upstream.commit);
    expect(excerptLicense.trim()).toBe(license.trim());
    const files = new Set(
      components.flatMap((i) => [i.source, ...i.examples, ...i.tests]),
    );
    const references = new Set(
      Object.values(guides).flatMap((g) =>
        [...g.walkthrough, ...g.usage.examples, ...g.usage.fixtures].map(
          (r) => r.source,
        ),
      ),
    );
    expect([...references].sort()).toEqual(Object.keys(snippets).sort());
    for (const { path, first, last, code } of Object.values(snippets)) {
      expect(files.has(path)).toBe(true);
      expect(path).toMatch(/\.st$/);
      expect(first).toBeGreaterThan(0);
      expect(code.split("\n")).toHaveLength(last - first + 1);
      expect(code.trim()).not.toBe("");
    }
  });

  for (const lesson of componentLessons) {
    it(
      lesson.component +
        " includes a walkthrough, usage, fixture and incremental ST exercise",
      () => {
        const item = components.find((c) => c.id === lesson.component)!;
        const g = guides[lesson.component];
        expect(g.purpose).toBeTruthy();
        expect(g.architecture.flow).toHaveLength(3);
        expect(g.architecture.rationale).toBeTruthy();
        expect(
          g.walkthrough.filter((r) => snippets[r.source].path === item.source)
            .length,
        ).toBeGreaterThanOrEqual(3);
        const examples = g.usage.examples.map((r) => snippets[r.source].path);
        const fixtures = g.usage.fixtures.map((r) => snippets[r.source].path);
        expect(examples.some((p) => p.includes("/showcase/"))).toBe(true);
        if (item.examples.length)
          expect(examples.some((p) => item.examples.includes(p))).toBe(true);
        expect(fixtures.length).toBeGreaterThan(0);
        expect(fixtures.every((p) => p.includes("/ctrl/test/"))).toBe(true);
        if (item.tests.length)
          expect(fixtures.some((p) => item.tests.includes(p))).toBe(true);
        for (const r of [
          ...g.walkthrough,
          ...g.usage.examples,
          ...g.usage.fixtures,
        ]) {
          expect(r.title).toBeTruthy();
          expect(r.note).toBeTruthy();
        }
        expect(g.evolution.naive).toContain(":=");
        expect(g.evolution.failure).toBeTruthy();
        expect(g.evolution.tradeoff).toBeTruthy();
        const { steps, check, result } = g.build;
        expect(steps).toHaveLength(3);
        expect(steps.every((s) => s.decision && s.code)).toBe(true);
        expect(steps[0].code).toMatch(/^FUNCTION_BLOCK /);
        expect(steps.at(-1)!.code).toMatch(/END_FUNCTION_BLOCK$/);
        expect(check).toBeTruthy();
        expect(result).toBeTruthy();
      },
    );
  }

  it("flags indirect evidence and distinguishes the step base from the guide", () => {
    const light = guides["AXOpen.Core.AxoTaskLight"].usage;
    expect(light.adaptation?.code).toContain("gauge.Execute(THIS)");
    expect(light.setup).toContain("No dedicated");
    expect(
      light.fixtures.every((f) =>
        snippets[f.source].path.endsWith("/AxoTaskTests.st"),
      ),
    ).toBe(true);
    expect(
      guides["AXOpen.Core.AxoComponent"].usage.fixtures[0].title,
    ).toContain("Indirect");
    expect(guides["AXOpen.Core.AxoStep"].architecture.contract).toContain(
      "extends AxoTaskLight",
    );
    expect(snippets.derivedTask.code).toContain("EXTENDS AxoTaskLight");
    expect(snippets.duplicateTest.code).toContain("ULINT#2");
    expect(snippets.warningTest.code).toContain("AcknowledgementRequired");
  });
});
