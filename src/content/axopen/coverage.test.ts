import { describe, it, expect } from "vitest";
import raw from "../../../docs/axopen-components.json?raw";
import license from "../../../docs/AXOPEN_LICENSE.txt?raw";
import type { Registry } from "../axopen";
import { coverage, readReview, type Readings } from "./coverage";
import data from "./readings.json";
import { studyLessons, sourceLessons } from "./lessons";
import { impact } from "./review";

const registry: Registry = JSON.parse(raw);
const { components, upstream } = registry;
const content: Readings = data;
const byId = new Map(components.map((c) => [c.id, c]));
const changed = (...paths: string[]) =>
  impact(registry, content, "b".repeat(40), paths);

describe("AXOpen evidence and coverage", () => {
  it("classifies every declaration once and counts only lessons with study material", () => {
    const counts = { interactive: 0, source: 0, reference: 0, gap: 0 };
    const focus = new Set(registry.roadmap.flatMap((t) => t.focus));
    expect(focus.size).toBe(109);
    for (const c of components) {
      const key = coverage(c);
      counts[key]++;
      if (
        focus.has(c.id) ||
        ((c.methods.length ||
          c.kind === "FUNCTION" ||
          c.kind === "INTERFACE") &&
          c.library !== "template.axolibrary")
      ) {
        expect(
          key === "interactive" ||
            key === "source" ||
            !!content.references[c.id],
          c.id,
        ).toBe(true);
      }
      if (content.references[c.id]) expect(key).toBe("reference");
    }
    expect(counts).toEqual({
      interactive: 10,
      source: 22,
      reference: 500,
      gap: 13,
    });
    expect(new Set(studyLessons.map((l) => l.component)).size).toBe(32);
    expect(Object.keys(content.chapters)).toEqual(
      sourceLessons.map((l) => l.component),
    );
    expect(Object.keys(content.references)).toHaveLength(125);
  });
  it("preserves qualified names and exact revision, license and ranges", () => {
    expect(data.commit).toBe(upstream.commit);
    expect(data.license.trim()).toBe(license.trim());
    const known = new Set(
      components.flatMap((c) => [c.source, ...c.examples, ...c.tests]),
    );
    for (const [id, pages] of Object.entries(content.chapters)) {
      expect(pages.length).toBeGreaterThanOrEqual(3);
      expect(pages.some((p) => p.path === byId.get(id)?.source)).toBe(true);
      expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    }
    for (const [id, p] of Object.entries(content.references))
      expect(byId.get(id)?.source).toBe(p.path);
    for (const p of [
      ...Object.values(content.chapters).flat(),
      ...Object.values(content.references),
    ]) {
      expect(known.has(p.path), p.path).toBe(true);
      expect(p.code.split("\n")).toHaveLength(p.last - p.first + 1);
      expect(p.code.trim()).toBeTruthy();
      expect(p.note.length).toBeGreaterThan(50);
    }
    const insight = components
      .filter((c) => c.name === "AxoInsight")
      .map((c) => content.references[c.id]);
    expect(insight[0].path).not.toBe(insight[1].path);
    expect(insight[0].note).not.toBe(insight[1].note);
    for (const item of components)
      for (const path of [...item.examples, ...item.tests])
        expect(content.anchors[item.id][path]).toBeGreaterThan(0);
  });
});

describe("revision comparison", () => {
  it("keeps all material immutable while following actual cyclic dependencies", () => {
    const path = byId.get("AXOpen.Core.AxoTaskLight")!.source;
    const report = changed(path);
    expect(
      report.affected.find((a) => a.component === "AXOpen.Core.AxoTaskLight")!
        .reasons,
    ).toContain(path);
    expect(report.affected.map((a) => a.lesson)).toEqual(
      expect.arrayContaining([
        "axopen-task",
        "axopen-step",
        "axopen-sequencer",
        "axopen-read-axoremotetask",
      ]),
    );
    expect(
      report.affected.some((a) => a.component === "AXOpen.Timers.PulseTimer"),
    ).toBe(false);
    expect(readReview(JSON.stringify(report), registry)).toEqual(
      JSON.parse(JSON.stringify(report)),
    );
    expect(upstream.commit).toBe(data.commit);
    expect(changed().affected).toEqual([]);
  });
  it("follows cross-library sources and citations in guides, practice and vendor comparisons", () => {
    const path = components.find((c) => c.name === "AxoIrc5")!.source;
    expect(changed(path).affected.map((a) => a.lesson)).toContain(
      "axopen-read-iaxorobotics",
    );
    expect(
      changed("src/components.drives/ctrl/test/AxoTestDrive.st").affected.map(
        (a) => a.lesson,
      ),
    ).toContain("axopen-drive");
    expect(
      changed("src/core/ctrl/test/AxoTask/AxoTaskTests.st").affected.map(
        (a) => a.component,
      ),
    ).toContain("AXOpen.Core.AxoTaskLight");
    const fixture = components.find((c) => c.name === "AxoAi")!.tests[0];
    expect(changed(fixture).affected.map((a) => a.lesson)).toContain(
      "axopen-read-axoai",
    );
    expect(changed("LICENSE").affected).toHaveLength(545);
    expect(
      changed(registry.supportingPackages[0].manifest).affected.length,
    ).toBeGreaterThan(0);
  });
  it("retains newly introduced PLC files for manual review and ignores external code", () => {
    const path = "src/new/ctrl/src/New.st";
    expect(changed(path, "src/new/Program.cs").unmapped).toEqual([path]);
    expect(changed("src/new/Program.cs").changed).toEqual([]);
  });
  it("rejects foreign, malformed and ambiguous imports", () => {
    const r = changed("LICENSE");
    for (const bad of [
      { ...r, base: "c".repeat(40) },
      { ...r, target: "HEAD" },
      null,
      { ...r, affected: [...r.affected, r.affected[0]] },
      { ...r, affected: [{ component: "unknown", reasons: ["a"] }] },
    ])
      expect(() => readReview(JSON.stringify(bad), registry)).toThrow();
  });
});
